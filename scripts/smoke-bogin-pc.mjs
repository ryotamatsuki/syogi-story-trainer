import {readFile} from "node:fs/promises";
import {
  run,d,base,url,button,cell,click,title,move,assert,expect,stored,seed,snapshot,
  prefix,completedChapter,write
} from "./bogin-ui-helpers.mjs";

const statsKey=prefix+"game-stats";
const metrics=[];
const captures=[];
async function layout(page,screen,{required=true,checkBoard=true}={}) {
  const result=await page.evaluate(()=>{
    const grid=document.querySelector(".boardGrid")?.getBoundingClientRect();
    const rects=[...document.querySelectorAll(".dojo button:not(.square):enabled,.dojo summary,.dojo select")].map(b=>{
      const {width,height}=b.getBoundingClientRect();
      return {name:(b.innerText||b.getAttribute("aria-label")||"").slice(0,32),width:Math.round(width*10)/10,height:Math.round(height*10)/10};
    }).filter(b=>b.width>0&&b.height>0);
    return {w:innerWidth,h:innerHeight,body:document.documentElement.scrollWidth,
      font:getComputedStyle(document.documentElement).fontSize,
      board:Math.round(grid?.width??0),boardHeight:Math.round(grid?.height??0),squares:document.querySelectorAll(".square").length,
      targets:rects.length,small:rects.filter(r=>r.width<44 || r.height<44)};
  });
  metrics.push({screen,...result});await write("layout-samples",metrics);
  assert(result.body<=result.w+1,screen+" "+JSON.stringify(result));
  if(checkBoard){
    assert.equal(result.squares,81);
    assert(Math.abs(result.board-result.boardHeight)<=1,JSON.stringify(result));
    assert(result.board>=Math.min(240,result.w*.74),screen+" "+JSON.stringify(result));
  }
  if(required)assert.deepEqual(result.small,[],screen);
}
async function humanGame(page){
  // A full game from startpos. The 19-ply continuation comes from the
  // pre-PvInterval hold:12:intro/normal:white game. Both sides are replayed
  // by interacting with the UI. Nothing is injected to end the game.
  const line=[...d.boginMoves("hold",12),..."8g8f 8b8f 9g9f 8f8h+ 7i8h B*6h 7h6h P*8e B*9g 5c5d 6g6f 5d5e R*5d 6a5b 5d8d 5e5f 8d8a+ 5f5g+ 8a7a".split(" ")];
  const final=d.replayUsi(line);
  assert.equal(final.result,"先手の勝ち");
  await page.goto(base);
  const play=page.locator(".playLayout");
  const exportGame=async()=>{
    const file=page.waitForEvent("download");
    await click(play,"JSON保存");
    const downloaded=await file;
    return JSON.parse(await readFile(await downloaded.path(),"utf8"));
  };
  await click(play,"新しい対局");
  await page.getByLabel("対局相手").selectOption("human");
  await click(play,"対局開始");
  for(const [i,usi] of line.entries()){
    const m=d.parseUsiMove(usi);
    if(m.drop) {
      const hand=play.locator(".handPiece:enabled").filter({hasText:d.pieceLabels[m.drop]});
      await hand.click();
      await expect(hand).toHaveAttribute("aria-pressed","true");
      if(!captures.includes("drop")){captures.push("drop");await snapshot(page,"pc-drop");}
    } else await cell(play,m.from).click();
    await cell(play,m.to).click();
    const dialog=page.getByRole("dialog");
    if(await dialog.isVisible()){
      if(!captures.includes("promotion")){captures.push("promotion");await snapshot(page,"pc-promotion");}
      await click(dialog,m.promote?"成る":"成らない");
    }
    if(i===line.length-1)break;
    await expect(play.locator(".moveList code")).toHaveText(line.slice(0,i+1));
    if(i===19){
      const saved=await exportGame();
      assert.deepEqual(saved.moves.map(x=>x.usi),line.slice(0,i+1));
      await page.reload();
      await page.locator('input[aria-label="棋譜JSON読み込み"]').setInputFiles({
        name:"interrupted.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(saved))
      });
      await page.locator(".analysisLayout").waitFor();
      await click(page.locator(".desktopTabs"),"対局");
      assert.deepEqual((await exportGame()),saved);
    }
  }
  await page.getByText("対局後レビュー",{exact:true}).waitFor();
  await snapshot(page,"pc-natural-end");
  await click(page.locator(".desktopTabs"),"対局");
  const game=await exportGame();
  assert.deepEqual(game,d.exportGameJson(final));
  assert.deepEqual(captures,["drop","promotion"]);
  const stats=await stored(page,statsKey);
  assert.equal(stats.games,1);assert.equal(stats.wins,0);assert.equal(stats.losses,0);
  await write("pc-natural-game",game);
  await click(play,"感想戦へ戻る");await click(page.locator(".desktopTabs"),"対局");
  await page.locator('input[aria-label="棋譜JSON読み込み"]').setInputFiles({
    name:"complete.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(game))
  });
  await page.locator(".analysisLayout").waitFor();
  await click(page.locator(".desktopTabs"),"対局");
  assert.deepEqual(await exportGame(),game);
  assert.deepEqual(await stored(page,statsKey),stats);
}
async function resign(page){
  await page.goto(base);
  const play=page.locator(".playLayout");
  await move(page,"7g7f",play);
  await expect(play.locator(".moveList li")).toHaveCount(2,{timeout:30000});
  const line=await play.locator(".moveList code").allTextContents();
  await play.getByText("対局操作",{exact:true}).click();
  await click(play,"投了");await click(page,"投了する");
  const review=page.getByRole("region",{name:"やねうら王の感想戦"});
  await expect(button(review,"感想戦を始める")).toBeVisible({timeout:45000});
  await click(review,"感想戦を始める");await click(review,"この局面から指し直す");
  await move(page,"2g2f",review);
  await snapshot(page,"pc-resignation-review");
  await click(review,"対局へ戻る");
  assert.deepEqual(await play.locator(".moveList code").allTextContents(),line);
  const stats=await stored(page,statsKey);
  assert.equal(stats.games,1);assert.equal(stats.wins,0);assert.equal(stats.losses,1);
  assert.equal(stats.resigns,1);assert.equal(stats.firstWinAt,undefined);
  await click(play,"感想戦へ戻る");await click(review,"対局へ戻る");
  assert.deepEqual(await stored(page,statsKey),stats);
}
async function sizes(page){
  await page.goto(url);
  await title(page,"棒銀の里");
  await layout(page,"entry-320",{checkBoard:false});
  await page.getByText("音量と演出",{exact:true}).click();
  await page.getByLabel("効果音").fill("0.15");
  await page.getByLabel("里の環境音").fill("0.1");
  await click(page,"消音");
  await page.getByLabel("動きを減らす").check();
  await page.getByLabel("会話を飛ばす").check();
  await page.reload();await title(page,"棒銀の里");
  const current=await stored(page,d.chapterKey);
  assert.equal(current.volume,0);assert.equal(current.ambience,0);
  assert.equal(current.reducedMotion,true);assert.equal(current.skipStory,true);
  await page.evaluate(()=>{
    const animate=Element.prototype.animate;
    window.boardAnimations=0;
    Element.prototype.animate=function(...args){
      if(this.closest(".boardGrid"))window.boardAnimations++;
      return animate.apply(this,args);
    };
  });
  await click(page,"見本から始める");
  await page.getByText("もっと練習する",{exact:true}).click();
  await click(page,"初手からお手本を見る");
  await click(page,"一手進む");
  await expect(page.getByLabel("棋譜位置")).toHaveValue("1");
  await click(page,"← 道場");
  assert.equal(await page.evaluate(()=>window.boardAnimations),0,"library respects in-app reduced motion");
  await click(page,"駒の動きから");
  await expect(page.locator(".silverCoach")).toHaveCount(0);
  await expect(page.locator(".silverReduced")).toHaveCount(1);
  await title(page,d.chapterDrills[0].name);
  await layout(page,"first-drill");
  for (const [width,height,scale] of [[844,390,100],[390,844,125],[375,812,150],[320,700,200],[768,1024,200],[1440,940,200]]) {
    await page.setViewportSize({width,height});
    await page.evaluate(async scale=>{
      document.documentElement.style.fontSize=scale+"%";
      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    },scale);
    await layout(page,"drill-"+scale+"-"+width);
    if(width===844||width===320)await snapshot(page,"size-"+width+"-"+scale);
  }
  await page.setViewportSize({width:390,height:844});
  await page.evaluate(()=>document.documentElement.style.fontSize="100%");
  await move(page,"2g2f");await expect(button(page,"次へ進む")).toBeVisible();
  assert.equal(await page.evaluate(()=>window.boardAnimations),0,"drill respects in-app reduced motion");
  await layout(page,"rotation-back");
  await page.reload();await click(page,"修行の続きを指す");
  await title(page,d.chapterDrills[1].name);
  assert((await stored(page,d.chapterKey)).drills.gate.firstIndependent);
}
async function keyboard(page){
  await seed(page,{[d.chapterKey]:completedChapter()});
  await page.goto(url);
  const record=button(page,"修了記録を見る");
  await record.focus();await page.keyboard.press("Enter");
  await title(page,"銀の試練を修了");
  await layout(page,"record-pc",{checkBoard:false});
  await click(page,"道場主に再挑戦");
  await page.getByLabel("難易度").selectOption("normal");
  await layout(page,"trial-pc",{checkBoard:false});
  await click(page,"5手の実戦稽古を始める");
  await layout(page,"guide-pc");
  const board=page.locator(".trainingBoard");
  await cell(board,d.usiToSquare("9g")).focus();await page.keyboard.press("Enter");
  await cell(board,d.usiToSquare("9f")).focus();await page.keyboard.press("Space");
  await expect(page.getByText(/やねうら王：|やねうら王（/).first()).toBeVisible({timeout:30000});
  const original=await stored(page);
  await click(page,"← 中断");
  await page.reload();
  await click(page,"前回の実戦を再開");
  assert.deepEqual(await stored(page),original);
  await snapshot(page,"pc-continued");
}
async function blockedStorage(page) {
  await page.addInitScript(()=>{
    for(const method of ["getItem","setItem"])Storage.prototype[method]=()=>{
      throw new DOMException("Test disabled storage","SecurityError");
    };
  });
  await page.goto(url);
  await click(page,"駒の動きから");
  await expect(page.getByRole("alert")).toContainText("進捗を保存できません");
  await move(page,"2g2f");
  await click(page,"次へ進む");
  await title(page,d.chapterDrills[1].name);
  const tabs=page.locator(".desktopTabs");
  await click(tabs,"設定");
  await page.getByLabel("対局・稽古の演出").uncheck();
  await click(page,"保存");
  await page.getByText(/設定を保存できません/).waitFor();
  for(const [label,pattern] of [["同梱ライブラリの利用条件",/Permission is hereby granted/],["評価データの利用条件",/MIT License/]]){
    const href=await page.getByRole("link",{name:label}).getAttribute("href");
    const response=await page.request.get(new URL(href,page.url()).href);
    assert(response.ok());assert.match(await response.text(),pattern);
  }
  await click(tabs,"アセット");
  await click(page,"PNG");
  await click(tabs,"設定");
  await expect(page.getByLabel("対局・稽古の演出")).not.toBeChecked();
  await click(tabs,"学習道場");
  await click(page,"修行の続きを指す");
  await title(page,d.chapterDrills[1].name);
}
await run([["blocked-storage-keeps-progress-in-tab",blockedStorage,1440],["orientation-zoom-mute",sizes,320],["pc-keyboard-and-resume",keyboard,1440],
  ["natural-end-drop-promotion-restore",humanGame,1440],["real-cpu-resign-review-stats",resign,1440]]);
