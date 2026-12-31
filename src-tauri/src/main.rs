use serde::{Deserialize, Serialize};
use std::{
    fs,
    io::{BufRead, BufReader, Write},
    path::{Path, PathBuf},
    process::{Child, ChildStdin, Command, Stdio},
    sync::mpsc::{self, Receiver},
    thread,
    time::{Duration, Instant, SystemTime, UNIX_EPOCH},
};
use tauri::Manager;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct EngineSettings {
    engine_path: String,
    working_directory: String,
    eval_directory: Option<String>,
    preset: String,
    threads: u32,
    #[serde(rename = "hashMB", alias = "hashMb")]
    hash_mb: u32,
    move_time_ms: u64,
    #[serde(rename = "multiPV", alias = "multiPv")]
    multi_pv: u32,
    ponder: bool,
    last_connection_test_at: Option<String>,
    connection_status: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct EngineCandidate {
    path: String,
    working_directory: String,
    label: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct EngineLine {
    depth: Option<u32>,
    score_cp: Option<i32>,
    mate: Option<i32>,
    pv: Option<Vec<String>>,
    multipv: Option<u32>,
    bound: bool,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct EngineMoveResult {
    bestmove: String,
    ponder: Option<String>,
    info: Vec<EngineLine>,
    source: String,
    message: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct EngineTestResult {
    ok: bool,
    severity: String,
    message: String,
    details: Vec<String>,
    settings: Option<EngineSettings>,
}

#[tauri::command]
fn discover_engines(root: String) -> Vec<EngineCandidate> {
    let mut candidates = Vec::new();
    collect_engine_candidates(Path::new(&root), &mut candidates);
    candidates.sort_by_key(|candidate| score_candidate(&candidate.path));
    candidates.truncate(40);
    candidates
}

#[tauri::command]
fn test_engine(app: tauri::AppHandle, settings: EngineSettings) -> EngineTestResult {
    let mut settings = normalize_settings(&settings);
    let validation = validate_settings(&settings, true);
    if let Some(mut result) = validation {
        if let Some(mut validated_settings) = result.settings.clone() {
            validated_settings.connection_status = Some(result.severity.clone());
            validated_settings.last_connection_test_at = Some(now_string());
            let _ = save_settings(&app, &validated_settings);
            result.settings = Some(validated_settings);
        }
        return result;
    }

    match run_engine_probe(&settings, 300) {
        Ok(result) => {
            settings.connection_status = Some("ok".to_string());
            settings.last_connection_test_at = Some(now_string());
            let _ = save_settings(&app, &settings);
            EngineTestResult {
                ok: true,
                severity: "success".to_string(),
                message: "エンジン接続に成功しました。".to_string(),
                details: vec![
                    format!("bestmove: {}", result.bestmove),
                    result
                        .info
                        .last()
                        .map(format_engine_line)
                        .unwrap_or_else(|| "info行は取得されませんでした。".to_string()),
                    "設定をローカルJSONに保存しました。".to_string(),
                ],
                settings: Some(settings),
            }
        }
        Err(error) => EngineTestResult {
            ok: false,
            severity: "error".to_string(),
            message: error.to_user_message(),
            details: vec![error.to_string()],
            settings: None,
        },
    }
}

#[tauri::command]
fn get_bestmove(
    settings: EngineSettings,
    moves: Vec<String>,
    move_time_ms: Option<u64>,
    position_sfen: Option<String>,
    search_move: Option<String>,
) -> Result<EngineMoveResult, String> {
    if let Some(sfen) = position_sfen.as_deref() {
        if !sfen.bytes().all(|c| b"PLNSGBRKplnsgbrk0123456789+/ bw-".contains(&c))
            || sfen.split(' ').count() != 4
        {
            return Err("SFENの形式が正しくありません。".into());
        }
    }
    if let Some(mv) = search_move.as_deref() {
        if !(4..=5).contains(&mv.len())
            || !mv.bytes().all(|c| b"123456789abcdefghiPLNSGBR*+".contains(&c))
        {
            return Err("解析する指し手の形式が正しくありません。".into());
        }
    }
    let settings = normalize_settings(&settings);
    validate_settings(&settings, true)
        .filter(|result| !result.ok)
        .map(|result| format!("{} {}", result.message, result.details.join(" ")))
        .map_or(Ok(()), Err)?;

    run_engine_bestmove(&settings, &moves, move_time_ms.unwrap_or(settings.move_time_ms),
        position_sfen.as_deref(), search_move.as_deref())
        .map_err(|error| error.to_user_message())
}

#[tauri::command]
fn save_app_data(app: tauri::AppHandle, key: String, value: serde_json::Value) -> Result<(), String> {
    let dir = app
        .path()
        .app_data_dir()
        .map_err(|error| error.to_string())?
        .join("store");
    fs::create_dir_all(&dir).map_err(|error| error.to_string())?;
    let safe_key = key
        .chars()
        .map(|ch| if ch.is_ascii_alphanumeric() || ch == '-' || ch == '_' { ch } else { '_' })
        .collect::<String>();
    let path = dir.join(format!("{}.json", safe_key));
    fs::write(path, serde_json::to_string_pretty(&value).unwrap()).map_err(|error| error.to_string())
}

#[tauri::command]
fn load_app_data(app: tauri::AppHandle, key: String) -> Result<Option<serde_json::Value>, String> {
    let dir = app
        .path()
        .app_data_dir()
        .map_err(|error| error.to_string())?
        .join("store");
    let safe_key = key
        .chars()
        .map(|ch| if ch.is_ascii_alphanumeric() || ch == '-' || ch == '_' { ch } else { '_' })
        .collect::<String>();
    let path = dir.join(format!("{}.json", safe_key));
    if !path.exists() {
        return Ok(None);
    }
    let text = fs::read_to_string(path).map_err(|error| error.to_string())?;
    serde_json::from_str(&text).map(Some).map_err(|error| error.to_string())
}

fn collect_engine_candidates(root: &Path, candidates: &mut Vec<EngineCandidate>) {
    let Ok(entries) = fs::read_dir(root) else {
        return;
    };

    for entry in entries.flatten() {
        let path = entry.path();
        if path.is_dir() {
            collect_engine_candidates(&path, candidates);
            continue;
        }
        let Some(extension) = path.extension().and_then(|value| value.to_str()) else {
            continue;
        };
        if !extension.eq_ignore_ascii_case("exe") {
            continue;
        }
        let file_name = path
            .file_name()
            .and_then(|value| value.to_str())
            .unwrap_or("USI engine")
            .to_string();
        let parent = path
            .parent()
            .map(|value| value.to_string_lossy().to_string())
            .unwrap_or_default();
        candidates.push(EngineCandidate {
            path: path.to_string_lossy().to_string(),
            working_directory: parent,
            label: file_name,
        });
    }
}

fn score_candidate(path: &str) -> i32 {
    let lower = path.to_lowercase();
    let mut score = 1000;
    if lower.contains("nnue") {
        score -= 300;
    }
    if lower.contains("halfkp_256") || lower.contains("halfkp256") {
        score -= 200;
    }
    if lower.contains("avx2") {
        score -= 80;
    }
    if lower.contains("sse42") {
        score -= 50;
    }
    if lower.contains("avx512") {
        score += 120;
    }
    score
}

fn validate_settings(settings: &EngineSettings, require_eval: bool) -> Option<EngineTestResult> {
    if settings.engine_path.trim().is_empty() || !Path::new(&settings.engine_path).exists() {
        return Some(EngineTestResult {
            ok: false,
            severity: "error".to_string(),
            message: "エンジン実行ファイルが見つかりません。".to_string(),
            details: vec!["設定画面で YaneuraOu の .exe ファイルを指定してください。".to_string()],
            settings: None,
        });
    }

    if !settings.engine_path.to_lowercase().ends_with(".exe") {
        return Some(EngineTestResult {
            ok: false,
            severity: "error".to_string(),
            message: "Windows用の .exe ファイルを指定してください。".to_string(),
            details: vec!["任意のコマンド文字列は実行しません。USIエンジンの実行ファイルだけを指定できます。".to_string()],
            settings: None,
        });
    }

    if settings.working_directory.trim().is_empty()
        || !Path::new(&settings.working_directory).exists()
    {
        return Some(EngineTestResult {
            ok: false,
            severity: "error".to_string(),
            message: "作業ディレクトリが見つかりません。".to_string(),
            details: vec!["通常はエンジン実行ファイルの親フォルダを指定します。".to_string()],
            settings: None,
        });
    }

    if require_eval {
        let nn_path = eval_nn_path(settings);
        if !nn_path.exists() {
            return Some(EngineTestResult {
                ok: false,
                severity: "warning".to_string(),
                message: "評価関数ファイル nn.bin が見つかりません。".to_string(),
                details: vec![
                    format!("確認したパス: {}", nn_path.to_string_lossy()),
                    "エンジン実行ファイルと同じフォルダに eval フォルダを作成してください。"
                        .to_string(),
                    "その中に nn.bin を配置してから、もう一度接続テストを実行してください。"
                        .to_string(),
                ],
                settings: Some(settings.clone()),
            });
        }
    }

    None
}

fn normalize_settings(settings: &EngineSettings) -> EngineSettings {
    let mut normalized = settings.clone();
    if normalized.working_directory.trim().is_empty() {
        normalized.working_directory = Path::new(&normalized.engine_path)
            .parent()
            .map(|path| path.to_string_lossy().to_string())
            .unwrap_or_default();
    }
    if normalized
        .eval_directory
        .as_deref()
        .map(str::trim)
        .unwrap_or_default()
        .is_empty()
    {
        normalized.eval_directory = Some(
            Path::new(&normalized.working_directory)
                .join("eval")
                .to_string_lossy()
                .to_string(),
        );
    }
    normalized.threads = normalized.threads.clamp(1, 16);
    normalized.hash_mb = normalized.hash_mb.clamp(16, 4096);
    normalized.move_time_ms = normalized.move_time_ms.clamp(100, 30_000);
    normalized.multi_pv = normalized.multi_pv.clamp(1, 8);
    normalized
}

fn eval_nn_path(settings: &EngineSettings) -> PathBuf {
    let eval_dir = settings
        .eval_directory
        .as_deref()
        .filter(|value| !value.trim().is_empty())
        .unwrap_or_else(|| settings.working_directory.as_str());
    Path::new(eval_dir).join("nn.bin")
}

fn run_engine_probe(settings: &EngineSettings, move_time_ms: u64) -> Result<EngineMoveResult, EngineError> {
    run_engine_bestmove(settings, &[], move_time_ms, None, None)
}

fn run_engine_bestmove(
    settings: &EngineSettings,
    moves: &[String],
    move_time_ms: u64,
    position_sfen: Option<&str>,
    search_move: Option<&str>,
) -> Result<EngineMoveResult, EngineError> {
    let mut session = EngineSession::start(settings)?;
    session.send("usi")?;
    session.wait_for("usiok", Duration::from_secs(15))?;
    session.send(&format!("setoption name Threads value {}", settings.threads))?;
    session.send(&format!("setoption name USI_Hash value {}", settings.hash_mb))?;
    session.send(&format!("setoption name MultiPV value {}", settings.multi_pv.max(1)))?;
    session.send("setoption name USI_OwnBook value false")?;
    if let Some(eval_dir) = settings.eval_directory.as_deref() {
        if !eval_dir.trim().is_empty() {
            session.send(&format!("setoption name EvalDir value {}", eval_dir))?;
        }
    }
    session.send(&format!(
        "setoption name USI_Ponder value {}",
        if settings.ponder { "true" } else { "false" }
    ))?;
    session.send("isready")?;
    session.wait_for("readyok", Duration::from_secs(45))?;
    session.send("usinewgame")?;
    if let Some(sfen) = position_sfen {
        let suffix = if moves.is_empty() { String::new() } else { format!(" moves {}", moves.join(" ")) };
        session.send(&format!("position sfen {}{}", sfen, suffix))?;
    } else if moves.is_empty() {
        session.send("position startpos")?;
    } else {
        session.send(&format!("position startpos moves {}", moves.join(" ")))?;
    }
    let search_moves = search_move.map_or_else(String::new, |mv| format!(" searchmoves {}", mv));
    session.send(&format!("go movetime {}{}", move_time_ms.clamp(100, 30_000), search_moves))?;
    let lines = match session.wait_until_bestmove(Duration::from_secs(30)) {
        Ok(lines) => lines,
        Err(error) => {
            let _ = session.send("stop");
            return Err(error);
        }
    };
    let mut info = Vec::new();
    let mut bestmove = None;
    let mut ponder = None;

    for line in lines {
        if line.starts_with("info ") {
            if let Some(parsed) = parse_info_line(&line) {
                info.push(parsed);
            }
        } else if line.starts_with("bestmove ") {
            let parts = line.split_whitespace().collect::<Vec<_>>();
            bestmove = parts.get(1).map(|value| value.to_string());
            if parts.get(2) == Some(&"ponder") {
                ponder = parts.get(3).map(|value| value.to_string());
            }
        }
    }

    session.quit();
    let Some(bestmove) = bestmove else {
        return Err(EngineError::Protocol("bestmove が返りませんでした。".to_string()));
    };
    let message = make_engine_message(&bestmove, &info);

    Ok(EngineMoveResult {
        bestmove,
        ponder,
        info,
        source: "usi".to_string(),
        message: Some(message),
    })
}

struct EngineSession {
    child: Child,
    stdin: ChildStdin,
    receiver: Receiver<String>,
    closed: bool,
}

impl EngineSession {
    fn start(settings: &EngineSettings) -> Result<Self, EngineError> {
        let mut command = Command::new(&settings.engine_path);
        command
            .current_dir(&settings.working_directory)
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .stderr(Stdio::piped());

        #[cfg(windows)]
        {
            use std::os::windows::process::CommandExt;
            command.creation_flags(0x08000000);
        }

        let mut child = command.spawn().map_err(EngineError::Io)?;
        let stdin = child
            .stdin
            .take()
            .ok_or_else(|| EngineError::Protocol("stdin を開けませんでした。".to_string()))?;
        let stdout = child
            .stdout
            .take()
            .ok_or_else(|| EngineError::Protocol("stdout を開けませんでした。".to_string()))?;
        let stderr = child.stderr.take();
        let (sender, receiver) = mpsc::channel();
        let stdout_sender = sender.clone();
        thread::spawn(move || {
            let reader = BufReader::new(stdout);
            for line in reader.lines().map_while(Result::ok) {
                let _ = stdout_sender.send(line);
            }
        });
        if let Some(stderr) = stderr {
            thread::spawn(move || {
                let reader = BufReader::new(stderr);
                for line in reader.lines().map_while(Result::ok) {
                    let _ = sender.send(format!("stderr: {}", line));
                }
            });
        }

        Ok(Self {
            child,
            stdin,
            receiver,
            closed: false,
        })
    }

    fn send(&mut self, command: &str) -> Result<(), EngineError> {
        writeln!(self.stdin, "{}", command).map_err(EngineError::Io)?;
        self.stdin.flush().map_err(EngineError::Io)?;
        Ok(())
    }

    fn wait_for(&self, token: &str, timeout: Duration) -> Result<Vec<String>, EngineError> {
        let started = Instant::now();
        let mut lines = Vec::new();
        while started.elapsed() < timeout {
            match self.receiver.recv_timeout(Duration::from_millis(100)) {
                Ok(line) => {
                    let matched = line.contains(token);
                    lines.push(line);
                    if matched {
                        return Ok(lines);
                    }
                }
                Err(mpsc::RecvTimeoutError::Timeout) => {}
                Err(_) => break,
            }
        }
        Err(EngineError::Timeout(format!("{} が返りませんでした。", token)))
    }

    fn wait_until_bestmove(&self, timeout: Duration) -> Result<Vec<String>, EngineError> {
        let started = Instant::now();
        let mut lines = Vec::new();
        while started.elapsed() < timeout {
            match self.receiver.recv_timeout(Duration::from_millis(100)) {
                Ok(line) => {
                    let matched = line.starts_with("bestmove ");
                    lines.push(line);
                    if matched {
                        return Ok(lines);
                    }
                }
                Err(mpsc::RecvTimeoutError::Timeout) => {}
                Err(_) => break,
            }
        }
        Err(EngineError::Timeout("bestmove が返りませんでした。".to_string()))
    }

    fn quit(&mut self) {
        if self.closed {
            return;
        }
        let _ = self.send("quit");
        let started = Instant::now();
        while started.elapsed() < Duration::from_millis(600) {
            if matches!(self.child.try_wait(), Ok(Some(_))) {
                self.closed = true;
                return;
            }
            thread::sleep(Duration::from_millis(30));
        }
        let _ = self.child.kill();
        let _ = self.child.wait();
        self.closed = true;
    }
}

impl Drop for EngineSession {
    fn drop(&mut self) {
        self.quit();
    }
}

fn parse_info_line(line: &str) -> Option<EngineLine> {
    let parts = line.split_whitespace().collect::<Vec<_>>();
    let mut parsed = EngineLine {
        depth: None,
        score_cp: None,
        mate: None,
        pv: None,
        multipv: None,
        bound: false,
    };

    let mut index = 0;
    while index < parts.len() {
        match parts[index] {
            "depth" => {
                parsed.depth = parts.get(index + 1).and_then(|value| value.parse().ok());
                index += 2;
            }
            "multipv" => {
                parsed.multipv = parts.get(index + 1).and_then(|value| value.parse().ok());
                index += 2;
            }
            "score" => {
                match parts.get(index + 1).copied() {
                    Some("cp") => {
                        parsed.score_cp = parts.get(index + 2).and_then(|value| value.parse().ok());
                    }
                    Some("mate") => {
                        parsed.mate = parts.get(index + 2).and_then(|value| value.parse().ok());
                    }
                    _ => {}
                }
                index += 3;
            }
            "pv" => {
                parsed.pv = Some(parts[index + 1..].iter().map(|value| value.to_string()).collect());
                break;
            }
            "lowerbound" | "upperbound" => {
                parsed.bound = true;
                index += 1;
            }
            _ => index += 1,
        }
    }

    if parsed.depth.is_none()
        && parsed.score_cp.is_none()
        && parsed.mate.is_none()
        && parsed.pv.is_none()
    {
        None
    } else {
        Some(parsed)
    }
}

fn make_engine_message(bestmove: &str, info: &[EngineLine]) -> String {
    let Some(line) = info
        .iter()
        .rev()
        .find(|line| line.score_cp.is_some() || line.mate.is_some())
    else {
        return format!("やねうら王系エンジンが指しました。bestmove: {}", bestmove);
    };

    if let Some(mate) = line.mate {
        return format!(
            "やねうら王系エンジンが指しました。bestmove: {} / mate {}",
            bestmove, mate
        );
    }

    format!(
        "やねうら王系エンジンが指しました。bestmove: {} / 評価値 {}",
        bestmove,
        line.score_cp.unwrap_or_default()
    )
}

fn format_engine_line(line: &EngineLine) -> String {
    let score = if let Some(cp) = line.score_cp {
        format!("score cp {}", cp)
    } else if let Some(mate) = line.mate {
        format!("score mate {}", mate)
    } else {
        "scoreなし".to_string()
    };
    let pv = line
        .pv
        .as_ref()
        .map(|moves| moves.join(" "))
        .unwrap_or_else(|| "pvなし".to_string());
    format!(
        "depth {} / multipv {} / {} / pv {}",
        line.depth
            .map(|value| value.to_string())
            .unwrap_or_else(|| "-".to_string()),
        line.multipv
            .map(|value| value.to_string())
            .unwrap_or_else(|| "-".to_string()),
        score,
        pv
    )
}

fn settings_path(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    let dir = app
        .path()
        .app_config_dir()
        .map_err(|error| error.to_string())?;
    fs::create_dir_all(&dir).map_err(|error| error.to_string())?;
    Ok(dir.join("app-settings.local.json"))
}

fn save_settings(app: &tauri::AppHandle, settings: &EngineSettings) -> Result<(), String> {
    let path = settings_path(app)?;
    let value = serde_json::json!({ "engine": settings });
    fs::write(path, serde_json::to_string_pretty(&value).unwrap()).map_err(|error| error.to_string())
}

fn now_string() -> String {
    let seconds = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|duration| duration.as_secs())
        .unwrap_or_default();
    format!("unix:{}", seconds)
}

#[derive(Debug, thiserror::Error)]
enum EngineError {
    #[error("{0}")]
    Io(#[from] std::io::Error),
    #[error("{0}")]
    Timeout(String),
    #[error("{0}")]
    Protocol(String),
}

impl EngineError {
    fn to_user_message(&self) -> String {
        match self {
            EngineError::Io(_) => "エンジンを起動できませんでした。CPUに合わない実行ファイルの場合はSSE42版またはSSE41版も試してください。".to_string(),
            EngineError::Timeout(message) => format!("エンジンがタイムアウトしました。{}", message),
            EngineError::Protocol(message) => format!("エンジン応答を確認できませんでした。{}", message),
        }
    }
}

fn main() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![
            discover_engines,
            test_engine,
            get_bestmove,
            save_app_data,
            load_app_data
        ])
        .run(tauri::generate_context!())
        .expect("failed to run tauri application");
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn yaneuraou_probe_startpos_bestmove() {
        let manifest_dir = Path::new(env!("CARGO_MANIFEST_DIR"));
        let project_dir = manifest_dir
            .parent()
            .expect("src-tauri should have a project parent");
        let work_dir = project_dir
            .join("yaneuraou-V900-git-win64-all")
            .join("NNUE_halfkp_256x2_32_32");
        let engine_path =
            work_dir.join("YaneuraOu_NNUE_halfkp_256x2_32_32-V900Git_AVX2.exe");
        let eval_dir = work_dir.join("eval");

        if !engine_path.exists() || !eval_dir.join("nn.bin").exists() {
            eprintln!("local YaneuraOu engine or eval/nn.bin is not present; skipping probe");
            return;
        }

        let settings = EngineSettings {
            engine_path: engine_path.to_string_lossy().to_string(),
            working_directory: work_dir.to_string_lossy().to_string(),
            eval_directory: Some(eval_dir.to_string_lossy().to_string()),
            preset: "normal".to_string(),
            threads: 1,
            hash_mb: 128,
            move_time_ms: 300,
            multi_pv: 1,
            ponder: false,
            last_connection_test_at: None,
            connection_status: None,
        };

        let result = run_engine_probe(&settings, 300).expect("YaneuraOu probe should return bestmove");
        assert_ne!(result.bestmove, "resign");
        assert!(
            !result.bestmove.trim().is_empty(),
            "bestmove should not be empty"
        );
    }
}
