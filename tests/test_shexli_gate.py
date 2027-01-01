import contextlib
import io
import json
from pathlib import Path
import tempfile
import unittest

from scripts.shexli_gate import GateError, evaluate, main


ROOT = Path(__file__).resolve().parents[1]
BASELINE = json.loads((ROOT / "scripts/shexli_baseline.json").read_text(encoding="utf-8"))
METADATA = {"shell-version": ["45", "46", "47", "48", "49", "50", "51"]}


def finding(rule_id, severity="warning", evidence_count=1):
    return {
        "rule_id": rule_id,
        "severity": severity,
        "message": f"test finding for {rule_id}",
        "evidence": [
            {"path": "extension.js", "line": index, "snippet": "test"}
            for index in range(evidence_count)
        ],
    }


def report(findings):
    return {
        "summary": {"finding_count": len(findings)},
        "findings": findings,
    }


def current_findings():
    return [
        finding("EGO-L-002", evidence_count=7),
        finding("EGO-L-003", evidence_count=6),
        finding("EGO-L-005", evidence_count=7),
        finding("EGO-M-004", severity="error"),
    ]


class ShexliGateTest(unittest.TestCase):
    def assert_rejected(self, findings, metadata=None, version="0.2.1", exit_code=0):
        with self.assertRaises(GateError):
            evaluate(
                report(findings),
                METADATA if metadata is None else metadata,
                BASELINE,
                version,
                exit_code,
            )

    def test_current_reviewed_baseline_passes(self):
        accepted = evaluate(
            report(current_findings()), METADATA, BASELINE, "0.2.1", 0
        )
        self.assertEqual(accepted["EGO-L-002"]["evidence"], 7)
        self.assertEqual(accepted["EGO-M-004"]["findings"], 1)

    def test_no_findings_passes(self):
        self.assertEqual(evaluate(report([]), METADATA, BASELINE, "0.2.1", 0), {})

    def test_unknown_rule_is_rejected(self):
        self.assert_rejected([finding("EGO-X-999")])

    def test_removed_timer_finding_is_rejected(self):
        self.assert_rejected([finding("EGO-L-004")])

    def test_non_allowlisted_error_is_rejected(self):
        self.assert_rejected([finding("EGO-L-002", severity="error", evidence_count=7)])

    def test_new_evidence_under_known_rule_is_rejected(self):
        self.assert_rejected([finding("EGO-L-003", evidence_count=7)])

    def test_duplicate_findings_are_rejected(self):
        self.assert_rejected([
            finding("EGO-M-004", severity="error"),
            finding("EGO-M-004", severity="error"),
        ])

    def test_metadata_with_unvalidated_version_is_rejected(self):
        self.assert_rejected(
            [finding("EGO-M-004", severity="error")],
            metadata={"shell-version": ["45", "46", "47", "48", "49", "50", "51", "52"]},
        )

    def test_analyzer_invocation_failure_is_rejected(self):
        self.assert_rejected([], exit_code=1)

    def test_analyzer_version_change_is_rejected(self):
        self.assert_rejected([], version="0.2.2")

    def test_invalid_json_returns_failure(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            report_path = root / "report.json"
            metadata_path = root / "metadata.json"
            report_path.write_text("not JSON", encoding="utf-8")
            metadata_path.write_text(json.dumps(METADATA), encoding="utf-8")
            with contextlib.redirect_stderr(io.StringIO()):
                result = main([
                    str(report_path),
                    str(metadata_path),
                    "--analyzer-version", "0.2.1",
                    "--analyzer-exit-code", "0",
                ])
        self.assertEqual(result, 1)


if __name__ == "__main__":
    unittest.main()
