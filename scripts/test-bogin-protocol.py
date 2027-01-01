"""Synthetic tests only. All cases are in memory and never become pilot evidence."""
import unittest
from unittest.mock import patch
from pathlib import Path
from importlib.util import spec_from_file_location, module_from_spec
from bogin_protocol import PARTICIPANT, TIMING, DEVICE, RC, BASE, order_for, records


def load(name):
    spec = spec_from_file_location(name, Path(__file__).with_name(name+".py"))
    module = module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


study = load("summarize-bogin-playtest")
device = load("summarize-bogin-devices")
forms = load("score-bogin-forms")
acceptance = load("check-bogin-acceptance")


def example(i, base=False):
    row = dict.fromkeys(PARTICIPANT, "")
    row.update(anonymous_id=("B" if base else "P")+f"{i:02d}", candidate_sha=BASE if base else RC,
               day0="2031-02-25", age_band="adult", consent="self", experience="new" if i < 9 else "experienced",
               first_visit="1", platform="pc", os_version="1", browser_version="2", network="wired", entry="first",
               first_success_seconds="180.0", last_without_help="variation", oral_help="0", hints="3", taps="100",
               mis_taps="5" if base else "2", backs="1", stops="0", wait_seconds="2.3", fatal="0")
    if not base:
        pre, post = order_for(i)
        row.update(pre_set=pre, post_set=post, form_state="valid", pre_correct="4", post_correct="6" if i % 2 else "5",
                   fun="4", decision_mattered="4", play_again="5", retry="1", main_line_ok="1", chapter="1",
                   rater_1="R01", rater_2="R02", attack_1="2", attack_2="2", wait_1="2", wait_2="2",
                   followup_day="2031-03-05", voluntary=str(int(i <= 6)), return_day="2031-03-04" if i <= 6 else "")
    return row


def device_case():
    row = dict.fromkeys(DEVICE, "1")
    row.update(device_id="D01", candidate_sha=RC, test_day="2031-04-03", platform="pc", model="demo",
               network="wifi", build_id=device.BUILD, p0="0", p1="0", issue_code="")
    obs = []
    for temp in ("cold", "warm"):
        for i in range(1, 11):
            point = dict.fromkeys(TIMING, "")
            point.update(device_id="D01", candidate_sha=RC, test_day=row["test_day"], temperature=temp,
                         run=str(i), entry="first" if i % 2 else "experienced", board_ms=str(2991+i), reply_ms=str(i),
                         analysis_ms=str(20+i), reply_source="usi", analysis_source="usi")
            obs.append(point)
    return row, obs


class ProtocolTests(unittest.TestCase):
    def test_complete_protocol_and_single_point_failures(self):
        # Synthetic boundary values only. No filled-in files, actual questions or keys.
        cohort = [example(i) for i in range(1, 13)] + [example(i, True) for i in range(1, 5)]
        scores = {r["anonymous_id"]: dict(form_state="valid", pre_correct=4, post_correct=int(r["post_correct"]))
                  for r in cohort[:12]}
        reasons = [dict(anonymous_id=p, candidate_sha=RC, prompt=pr, board_fact="fixture")
                   for p in scores for pr in ("attack", "wait")]
        decisions = [dict(candidate_sha=RC, criterion=k, reviewer_id="R03", independent="1",
                          decision_date="2031-04-04", value=str(acceptance.TARGETS.get(k, "pass")),
                          evidence_ref="fixture", reason_code="test")
                     for k in [*acceptance.TARGETS, *acceptance.GATES]]
        hardware, timings = [], []
        for i, platform in enumerate(("ios-safari", "android-chrome", "pc"), 1):
            hw, obs = device_case()
            hw.update(device_id=f"D{i:02d}", platform=platform)
            hardware.append(hw)
            timings.extend([{**r, "device_id":hw["device_id"]} for r in obs])
        grades = {"all_approved":True}
        review = dict(total=94, with_rationale=94, coach_precision=.8, assertions_reviewed=36, assertion_issues=0)
        pairs = [dict(left=str(i), right="example", reason="fixture", left_goal="a", right_goal="b",
                      decision="distinct", finding_code="") for i in range(36)]
        tables = dict(REVIEW=[], PAIRS=pairs, PLAYTEST_RECORD=cohort, PLAYTEST_REASONS=reasons, DEVICE_RECORD=hardware,
                      DEVICE_TIMINGS=timings, INDEPENDENT_DECISION=decisions, ISSUE_RECORD=[])
        with patch.object(acceptance, "records", side_effect=lambda path, fields: tables[path.stem]), \
             patch.object(acceptance.forms, "run", return_value=dict(review=grades, scores=scores, responses=240)), \
             patch.object(acceptance, "pin_json"), patch.object(acceptance, "blind", return_value=review):
            def verdict():
                return acceptance.run(Path("synthetic"))

            self.assertEqual(verdict()["result"], "recorded_pass")
            for record, key, value, criterion in [
                (review, "coach_precision", .79, "independent_coach_check"),
                (review, "assertion_issues", 1, "independent_coach_check"),
                (review, "with_rationale", 93, "blind_review_complete"),
                (cohort[0], "main_line_ok", "0", "observed_clear_and_retained_record"),
                (cohort[0], "fatal", "1", "cohort_and_followup"),
                (cohort[0], "return_day", "2031-03-05", "cohort_and_followup"),
                (cohort[-1], "platform", "ios-safari", "cohort_and_followup"),
                (timings[0], "board_ms", "17000", "three_platforms"),
                (grades, "all_approved", False, "all_reviews_approved"),
                (decisions[-1], "value", "", "seven_gates"),
                (decisions[0], "value", "12", "scores_and_mandatory_minima"),
            ]:
                with self.subTest(field=key, value=value), patch.dict(record, {key:value}):
                    current = verdict()
                    self.assertEqual(current["result"], "withheld")
                    self.assertIn(criterion, current["unmet_or_unknown"])
            tables["ISSUE_RECORD"].append(dict(issue_id="I001", candidate_sha=RC, record_date="2031-04-04",
                                                area="test", repro_code="fixture", evidence_ref="fixture", severity="P1",
                                                fix_sha=BASE, recheck_date="2031-04-05", recheck_result="pass"))
            self.assertIn("no_open_critical_reports", verdict()["unmet_or_unknown"])
            pairs[0]["decision"] = "hold"
            with self.assertRaises(ValueError):
                verdict()
            pairs[0]["finding_code"] = "I001"
            self.assertIn("judgment_overlap_review", verdict()["unmet_or_unknown"])

    def test_independent_scoring_and_gates(self):
        self.assertIsNone(acceptance.decisions([])["total"])
        self.assertFalse(acceptance.decisions([])["all_gates"])
        rows = []
        for k in [*acceptance.TARGETS, *acceptance.GATES]:
            rows.append(dict(candidate_sha=RC, criterion=k, reviewer_id="R03", independent="1",
                             decision_date="2031-03-06", value=str(acceptance.TARGETS.get(k, "pass")),
                             evidence_ref="fixture", reason_code="test"))
        result = acceptance.decisions(rows)
        self.assertEqual(result["total"], 80)
        self.assertTrue(result["numerical_thresholds"])
        self.assertTrue(result["all_gates"])
        rows[0]["value"] = "12"
        rows[4]["value"] = "9"
        rows[-1]["value"] = "pending"
        result = acceptance.decisions(rows)
        self.assertEqual(result["total"], 80)
        self.assertFalse(result["numerical_thresholds"])
        self.assertFalse(result["all_gates"])
        rows[1]["independent"] = "0"
        with self.assertRaises(ValueError):
            acceptance.decisions(rows)

    def test_raw_records_support_scores(self):
        row = example(1)
        scores = {"P01": {"pre_correct": 4, "post_correct": 6, "form_state": "valid"}}
        reasons = [dict(anonymous_id="P01", candidate_sha=RC, prompt=prompt, board_fact="test")
                   for prompt in ("attack", "wait")]
        self.assertEqual(acceptance.reconcile([row], scores, reasons), 2)
        for supplied, observations in [({}, reasons), (scores, reasons[:1]), (scores, reasons*2)]:
            with self.assertRaises(ValueError):
                acceptance.reconcile([row], supplied, observations)
        row["pre_correct"] = "3"
        with self.assertRaises(ValueError):
            acceptance.reconcile([row], scores, reasons)

    def test_no_volunteers(self):
        root = Path(__file__).resolve().parent.parent/"docs/bogin"
        self.assertTrue(all(v is None for v in study.summarize([])["criteria_descriptive_only"].values()))
        self.assertEqual(device.summarize([], [])["status"], "unmeasured")
        for filename, schema in (("PLAYTEST_RECORD", PARTICIPANT), ("DEVICE_RECORD", DEVICE), ("DEVICE_TIMINGS", TIMING)):
            self.assertEqual(records(root/(filename+".csv"), schema), [])

    def test_thresholds(self):
        cohort = [example(i) for i in range(1, 13)]
        refs = [example(i, True) for i in range(1, 5)]
        result = study.summarize(cohort+refs)
        self.assertTrue(all(result["criteria_descriptive_only"].values()))
        self.assertEqual(result["outcomes"]["change_pp"]["median"], 15)
        self.assertEqual(result["outcomes"]["revisit"]["share_registered"], .5)
        self.assertEqual(result["operations"]["paired_change"]["median"], -3)
        self.assertEqual(result["status"], "for_independent_review")
        cohort[0].update(return_day="", voluntary="", followup_day="", missing_reason="tracking", wait_1="1")
        lost = study.summarize(cohort)
        self.assertEqual(lost["outcomes"]["revisit"]["observed"], 11)
        self.assertEqual(lost["outcomes"]["revisit"]["share_registered"], .4167)
        self.assertEqual(lost["outcomes"]["explained"]["yes"], 11)
        self.assertEqual(lost["outcomes"]["disagreement"]["yes"], 1)
        self.assertIsNone(lost["operations"]["improved"])
        self.assertEqual(lost["status"], "incomplete")

    def test_bad_data_and_missing(self):
        row = example(1)
        with self.assertRaises(ValueError):
            study.summarize([row, row])
        for change in (dict(age_band="minor"), dict(candidate_sha=BASE), dict(pre_set="B"), dict(post_correct="11"),
                       dict(rater_1="R02"), dict(return_day=row["day0"]), dict(followup_day="2031-03-04"),
                       dict(oral_help="1"), dict(fun="nan"), dict(anonymous_id="name")):
            with self.assertRaises(ValueError):
                study.summarize([{**row, **change}])
        row.update(post_correct="", form_state="hold", missing_reason="dispute", fatal="1")
        result = study.summarize([row])
        self.assertEqual(result["outcomes"]["change_pp"]["n"], 0)
        self.assertFalse(result["criteria_descriptive_only"]["zero_fatal"])
        row.update(return_day="2031-03-05", voluntary="1", last_without_help="entry", oral_help="1",
                   help_kind="move", help_seconds="30")
        result = study.summarize([row])
        self.assertEqual(result["outcomes"]["revisit"]["yes"], 0)
        self.assertEqual(result["outcomes"]["unassisted"]["yes"], 0)

    def test_device_sample_and_failure(self):
        row, obs = device_case()
        result = device.summarize([row], obs)
        self.assertEqual(result["status"], "incomplete_or_failed")
        self.assertEqual(result["devices"]["D01"]["cold"]["board_ms"]["p90"], 3000)
        self.assertEqual(result["devices"]["D01"]["warm"]["reply_ms"]["p50"], 5)
        self.assertTrue(result["devices"]["D01"]["ready_for_review"])
        self.assertFalse(device.summarize([row], obs[:-1])["devices"]["D01"]["complete"])
        with self.assertRaises(ValueError):
            device.summarize([row], obs + [obs[0]])
        row.update(p1="1", issue_code="I001")
        self.assertFalse(device.summarize([row], obs)["devices"]["D01"]["ready_for_review"])
        obs[0]["reply_source"] = "practice"
        with self.assertRaises(ValueError):
            device.summarize([row], obs)
        obs[0].update(reply_ms="", missing_reason="device")
        self.assertEqual(device.summarize([row], obs)["devices"]["D01"]["cold"]["reply_ms"]["n"], 9)

    def test_form_scoring(self):
        # Artificial key and moves to exercise the scorer. No assessor items.
        orders = {k: [k+str(i) for i in range(1, 11)] for k in "AB"}
        keys = {k: dict(plan="攻める", legal=["7g7f", "2g2f", "9g9f"], answers=["7g7f", "2g2f"])
                for form in orders.values() for k in form}
        rows = [dict(anonymous_id="P01", candidate_sha=RC, stage=stage, form=form, number=str(i),
                     plan="攻める", usi="2g2f", missing_reason="", disputed="0")
                for stage, form in (("pre","A"), ("post","B")) for i in range(1, 11)]
        rows[0].update(plan="待つ")
        rows[1].update(usi="9g9f")
        rows[2].update(usi="", plan="", missing_reason="pass")
        scored = forms.score(rows, keys, orders)["P01"]
        self.assertEqual(scored, {"pre_correct":7, "post_correct":10, "form_state":"valid"})
        self.assertEqual(forms.score(rows[:-1], keys, orders)["P01"]["form_state"], "missing")
        rows[2].update(disputed="1")
        self.assertEqual(forms.score(rows, keys, orders)["P01"]["form_state"], "hold")
        with self.assertRaises(ValueError):
            forms.score(rows+[rows[0]], keys, orders)
        rows[2].update(form="B")
        with self.assertRaises(ValueError):
            forms.score(rows, keys, orders)


if __name__ == "__main__":
    unittest.main()
