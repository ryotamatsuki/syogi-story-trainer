import {
  run,d,base,url,button,click,title,move,assert,expect,stored,seed,snapshot,
  trialKey,prefix,shortGame,guideTurn,branch,completedChapter
} from "./bogin-ui-helpers.mjs";

const storyKey=prefix+"story-progress";
async function story(page){
  // Seed just the old story prerequisite. All chapter decisions use the interface.
  await seed(page,{[storyKey]:{activeChapterId:"silver_village",completed:{forest_of_pieces:true},badges:{},affinity:{},titles:{}}});
  await click(page,"その他");await click(page,"従来のストーリー");
  await click(page,"棒銀の里で稽古する");
  await title(page,"棒銀の里");
  await click(page,"駒の動きから");
  await expect(page.locator(".silverInstruction")).toContainText("一マス");
  for(const t of d.chapterDrills){
    await title(page,t.name);
    if(t.strategy)await click(page,t.strategy);
    await move(page,t.answers[0]);
    await click(page,"次へ進む");
  }
  await title(page,"道場主との一局");
  await page.getByLabel("開始局面").selectOption("block");
  await click(page,"5手の実戦稽古を始める");
  const original=await shortGame(page,"2h2f");
  await expect(page.locator(".dojoComplete")).toContainText("遮る歩");
  await click(page,"感想戦へ進む");
  await click(page,"次の手");
  await click(page,"実戦手と応手");
  await branch(page,original,1);
  const focus=await page.locator(".boginPlayerHeader strong").textContent();
  const outcome=await page.getByText(/^本譜 ·/).textContent();
  const goal=await page.locator(".boginNotes .dojoCard").last().locator("p").innerText();
  await click(page,/^関連稽古「/);
  const quiz=await stored(page);
  assert.equal(quiz.place.index,1);assert.equal(quiz.place.tried,true);
  assert.deepEqual(await stored(page,trialKey),original);
  const task=d.chapterReviewTasks.find(t=>t.id===quiz.ids[0]);
  await move(page,task.answers[0]);
  await click(page,"稽古を完了");await click(page,"感想戦に戻る");
  assert.deepEqual(await stored(page),original);
  assert.equal(await page.locator(".boginPlayerHeader strong").textContent(),focus);
  assert.equal(await page.getByText(/^本譜 ·/).textContent(),outcome);
  await expect(button(page,"感想戦を終えて章へ")).toBeEnabled();
  await snapshot(page,"review-resumed-390");
  await click(page,"感想戦を終えて章へ");
  await click(page,"← 道場");
  const story=page.locator(".storyLayout");
  await expect(story.locator(".storyRequirements")).toContainText("達成 棒銀の里の修行・実戦・感想戦");
  await click(story,"章を完了");
  const saved=await stored(page,storyKey);
  assert.equal(saved.completed.silver_village,true);
  assert.equal(saved.badges.badgeBogin,true);assert.equal(saved.affinity.gin_shinobi,1);
  await page.locator(".storyChapterCard").filter({hasText:"棒銀の里"}).click();
  await expect(button(story,"章を完了")).toBeDisabled();
  await click(page,"棒銀の里で稽古する");
  await click(page,"前回の実戦の感想戦");
  await click(page,"次の手");
  await click(page,"同じ局面から再挑戦");
  const retry=await stored(page);
  assert.equal(retry.retryGoal,goal);
  assert.deepEqual(retry.moves,original.moves.slice(0,original.startLength));
  for(const k of ["profile","modelStart","target","difficulty"])assert.equal(retry[k],original[k]);
  assert.notEqual(retry.gameId,original.gameId);
  assert.deepEqual(await stored(page,prefix+"bogin-last-game-v1"),original);
  assert.equal((await stored(page,storyKey)).affinity.gin_shinobi,1);
  await snapshot(page,"retry-390");
}
async function manualReview(page) {
  await seed(page,{[d.chapterKey]:completedChapter({complete:false})});
  await page.addInitScript(()=>{
    const W=window.Worker;
    window.Worker=class extends W {
      constructor(url,opts){if(String(url).includes("yaneuraou"))throw Error("QA worker unavailable");super(url,opts);}
    };
  });
  await page.goto(url);
  await click(page,"道場主に挑む");
  await page.getByLabel("難易度").selectOption("normal");
  await page.getByLabel("道場主の棋風").selectOption("defense");
  await page.getByLabel("開始局面").selectOption("block");
  await click(page,"5手の実戦稽古を始める");
  const game=await shortGame(page,"2h2f");
  assert.equal(game.sources.every(source=>source==="practice"),true);
  const record=await stored(page,d.chapterKey);
  assert.equal(record.practice,true);
  assert.equal(record.mastery.games.length,0);
  await click(page,"感想戦へ進む");
  await click(page,"AIの候補と比較");
  await page.getByText(/解析は未取得|解析を取得できません/).first().waitFor();
  await expect(page.getByText(/実戦手 [+-]?\d+ ／候補手/)).toHaveCount(0);
  await branch(page,game);
  await click(page,/^関連稽古「/);
  const quiz=await stored(page);
  await click(page,"ヒント 0/3");
  await page.reload();await click(page,"関連稽古を再開");
  await expect(button(page,"ヒント 1/3")).toBeVisible();
  const related=d.chapterReviewTasks.find(t=>t.id===quiz.ids[0]);
  await move(page,related.answers[0]);await click(page,"稽古を完了");
  await click(page,"感想戦に戻る");
  await expect(button(page,"感想戦を終えて章へ")).toBeEnabled();
  await click(page,"同じ局面から再挑戦");
  const next=await stored(page);
  assert.equal(next.difficulty,"normal");assert.equal(next.profile,"defense");
  assert.equal(next.modelStart,"block");assert.equal(next.humanTurns,0);
  assert.deepEqual(await stored(page,prefix+"bogin-last-game-v1"),game);
}
async function resignation(page) {
  await seed(page,{[d.chapterKey]:completedChapter({complete:false})});
  await page.goto(url);
  await click(page,"道場主に挑む");await click(page,"初期局面から通常対局");
  await guideTurn(page,"7g7f");
  await click(page,"投了");await click(page,"感想戦へ進む");
  await expect(page.getByText(/^本譜 ·/)).toContainText("自分から投了");
  const game=await stored(page);
  assert.equal((await stored(page,d.chapterKey)).practice,false);
  await click(page,/^関連稽古「/);
  await page.reload();
  await click(page,"関連稽古を再開");await click(page,"← 中断");
  await expect(page.getByText(/^本譜 ·/)).toContainText("自分から投了");
  assert.deepEqual(await stored(page),game);
  assert.deepEqual(await stored(page,trialKey),game);
  await expect(button(page,"感想戦を終えて章へ")).toHaveCount(0);
}
async function courses(page){
  await seed(page,{[d.chapterKey]:completedChapter({missed:["exam-wait"]})});
  await page.goto(url);await click(page,"修了記録を見る");
  await click(page,/^次の稽古「/);
  const t=d.chapterDrills.find(t=>t.id==="exam-wait");
  await title(page,t.name);await click(page,t.strategy);await move(page,t.answers[0]);
  await click(page,/修了記録に戻る|次へ進む|修了記録へ戻る/);
  assert.equal((await stored(page,d.chapterKey)).drills[t.id].firstIndependent,false);
  await click(page,"次章「四間飛車の港」へ");
  await click(page,"入門");
  for(const [i,c] of d.courses.slice(1).entries()){
    const card=page.locator(".dojoCourse").nth(i+1);
    await expect(card).toContainText(c.objective);
    await expect(button(card,"章を開く")).toBeEnabled();
    for(const kind of ["basic","branch"]){
      if(await card.locator("details").getAttribute("open")===null)await card.locator("summary").click();
      await click(card,kind==="basic"?/^基本の型/:/^変化 ·/);
      const tasks=d.pathTasks(c,kind);
      for(const [index,task] of tasks.entries()) {
        await move(page,task.answers[0]);
        await click(page,index===tasks.length-1?"稽古を完了":"次の問題");
      }
      await title(page,"稽古完了！");await click(page,"学習道場に戻る");
    }
    if(await card.locator("details").getAttribute("open")===null)await card.locator("summary").click();
    await click(card,/^変化局面で実戦/);
    const game=await shortGame(page);
    assert.equal(game.courseId,c.id);
    await click(page,"感想戦へ進む");
    await expect(page.locator(".boginNotes")).toContainText(c.objective);
    await branch(page,game);
    assert(d.chapterDone(await stored(page,d.DOJO_KEY),c));
    await snapshot(page,"other-course-"+c.id);
    await click(page,"同じ局面から再挑戦");
    assert.deepEqual((await stored(page)).moves,d.courseEnd(c,"branch"));
    await click(page,"← 中断");
    assert.equal((await stored(page,d.DOJO_KEY)).guides[c.id],1);
    await expect(card.locator(".dojoChip")).toHaveText("達成");
    console.log(c.id,"basic + branch + 5 moves + review + retry");
  }
}
await run([["story-to-same-retry",story],["fallback-reload-review",manualReview,430],
  ["resignation-preservation",resignation,375],["three-other-chapters",courses,768]]);
