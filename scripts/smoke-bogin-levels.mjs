import {
  run, d, title, url, button, click, move, assert, expect, stored, seed, snapshot,
  trialKey, shortGame, completedChapter
} from "./bogin-ui-helpers.mjs";

const chapter=page=>stored(page,d.chapterKey);
async function challenges(page) {
  const first=new Date("2027-01-03T16:00:00Z");
  const next=new Date(first.getTime()+86400000);
  await page.clock.setFixedTime(first);
  const previous=completedChapter({legacy:true});
  await seed(page,{[d.chapterKey]:previous});
  await page.goto(url);
  await click(page,"修了記録を見る");
  // Opening the record must not rewrite a twelve-drill save.
  assert.deepEqual(await chapter(page),previous);
  const heading=page.locator(".silverEnding dd").first();
  await expect(heading).toHaveText("銀");
  await expect(button(page,"見知らぬ十局に挑戦")).toBeDisabled();
  await expect(button(page,"後日の十局に挑戦")).toBeDisabled();
  for(const level of ["G","T","R"]) {
    if(level==="R") {
      await expect(button(page,"後日の十局に挑戦")).toBeDisabled();
      await page.clock.setFixedTime(next);
      await page.reload();
      await click(page,"修了記録を見る");
    }
    await click(page,d.levelNames[level]+"に挑戦");
    for(const [i,t] of d.levels[level].entries()) {
      await page.getByText(new RegExp("初回の方針と一手を記録.*"+(i+1)+"/"+d.levels[level].length)).waitFor();
      if(i===0&&level==="G"){
        await snapshot(page,"challenge-390");
        await click(page,"ヒント 0/3");
        await page.reload();
        await click(page,"修了記録を見る");
        await click(page,d.levelNames[level]+"に挑戦");
        await expect(button(page,"ヒント 1/3")).toBeEnabled();
        await click(page,"ヒント 1/3");await click(page,"ヒント 2/3");
        await expect(button(page,"ヒント 3/3")).toBeDisabled();
      }
      if(i===0&&level!=="G"){
        await click(page,d.strategies.find(s=>s!==t.plan));
        await move(page,t.trap[0]);
        await expect(page.getByRole("status").filter({hasText:t.warning})).toBeVisible();
        const attempt=(await chapter(page)).mastery.items[t.id].first;
        assert.equal(attempt.usi,t.trap[0]);
        await click(page,"元の局面へ戻る");
      }
      await click(page,t.plan);
      await move(page,t.answers.at(-1));
      await click(page,"相手の応手を見る");
      await click(page,"自分の手に戻す");
      const record=(await chapter(page)).mastery.items[t.id];
      assert.equal(d.firstCorrect(t,record),i!==0);
      if(i===0&&level==="G")assert.equal(record.first.hint,3);
      if(i===0&&level!=="G")assert.equal(record.first.usi,t.trap[0]);
      await click(page,i===d.levels[level].length-1?"巻物に戻る":"次の局面へ");
    }
    await expect(heading).toHaveText("銀");
    const progress=await chapter(page);
    assert.equal(progress.legacyComplete,true);
    assert.equal(d.levelResult(progress.mastery,level).passed,true);
    assert.deepEqual(progress.drills,previous.drills);
    assert.equal(progress.version,2);
  }
  await snapshot(page,"ledger-390");
  const old=await chapter(page);
  await click(page,"分岐の五番勝負を復習");
  const t=d.levels.G[0];
  await click(page,t.plan);await move(page,t.answers[0]);
  await click(page,"修了記録へ戻る");
  assert.deepEqual((await chapter(page)).mastery,old.mastery);
  await click(page,"← 章の地図");
  await click(page,"追加の応用試験へ");
  await title(page,d.chapterDrills.find(t=>t.id==="exam-wait").name);
}

async function skills(page) {
  await seed(page,{[d.chapterKey]:completedChapter()});
  await page.goto(url);
  for(const [i,start,first] of [[0,"block","2h2f"],[1,"before","2e2d"],[2,"bishop","7g7f"]]) {
    await click(page,"修了記録を見る");
    await click(page,"道場主に再挑戦");
    await page.getByLabel("開始局面").selectOption(start);
    await page.getByLabel("難易度").selectOption(i===1?"normal":"easy");
    await page.getByLabel("道場主の棋風").selectOption(i===0?"attack":"defense");
    await click(page,"5手の実戦稽古を始める");
    if(i===1)await click(page,"師匠に候補を聞く");
    const result=await shortGame(page,first);
    assert.equal(result.usedHint===true,i===1);
    assert.equal(result.sources.length,5);
    assert(result.sources.every(s=>s==="usi"),JSON.stringify(result));
    assert.equal((await chapter(page)).mastery.games.length,i===2?2:1);
    const earned=await stored(page,d.DOJO_KEY);
    assert.equal(earned.guides.bogin,i+1);
    await page.reload();
    await click(page,"前回の実戦の感想戦");
    assert.deepEqual(await stored(page,trialKey),result);
    await click(page,"← 棒銀");
    await page.reload();
    assert.deepEqual(await stored(page,d.DOJO_KEY),earned);
    await title(page,"棒銀の里");
  }
  await click(page,"修了記録を見る");
  await expect(page.locator(".silverLedger")).toContainText("2/2局");
  await expect(page.locator(".silverEnding dd").first()).toHaveText("銀");
  await snapshot(page,"trial-skills-430");
}

async function corrupt(page) {
  const trial={type:"guide",modelStart:"before",startLength:14,humanTurns:99,moves:d.boginStart("before"),
    courseId:"bogin",kind:"basic",chapterTrial:true,difficulty:"normal",complete:true,profile:"unknown"};
  await seed(page,{[trialKey]:trial,[d.chapterKey]:{cursor:888,drills:{gate:{solved:"5a1a"}},mastery:{items:{T01:{}},version:"old"}}});
  await page.goto(url);
  await title(page,"棒銀の里");
  assert.equal(await button(page,"前回の実戦の感想戦").count(),0);
  await click(page,"対局経験あり");
  await move(page,"2g2f");
  await expect(button(page,"次へ進む")).toBeEnabled();
  assert.deepEqual(await stored(page,trialKey),trial);
}
await run([["legacy-migration-and-25-levels",challenges],["real-usi-earned-and-hinted",skills,430],["invalid-save-ignored",corrupt]]);
