#!/usr/bin/env python3
"""Reject new shexli findings outside the explicitly reviewed baseline."""

import argparse
from collections import Counter
import json
from pathlib import Path
import re
import sys


class GateError(Exception):
    """A report, metadata file, or baseline violates the gate contract."""


def _load_json(path):
    try:
        with open(path, encoding="utf-8") as stream:
            return json.load(stream)
    except (OSError, UnicodeError, json.JSONDecodeError) as error:
        raise GateError(f"cannot read valid JSON from {path}: {error}") from error


def _validate_metadata(metadata):
    if not isinstance(metadata, dict):
        raise GateError("metadata.json must contain an object")
    versions = metadata.get("shell-version")
    if not isinstance(versions, list) or not versions:
        raise GateError("metadata shell-version must be a non-empty array")
    if any(not isinstance(version, str) or not re.fullmatch(r"[1-9][0-9]*", version)
           for version in versions):
        raise GateError("metadata shell-version entries must be numeric major strings")
    if len(set(versions)) != len(versions):
        raise GateError("metadata shell-version entries must be unique")


def evaluate(report, metadata, baseline, analyzer_version, analyzer_exit_code):
    """Return accepted finding counts or raise GateError for a CI failure."""
    if not isinstance(baseline, dict):
        raise GateError("baseline must contain a JSON object")
    if analyzer_exit_code != 0:
        raise GateError(f"shexli invocation failed with exit code {analyzer_exit_code}")

    expected_version = baseline.get("analyzer_version")
    if analyzer_version != expected_version:
        raise GateError(
            f"shexli version changed from baselined {expected_version!r} "
            f"to {analyzer_version!r}; review and update the baseline explicitly"
        )

    _validate_metadata(metadata)
    if not isinstance(report, dict) or not isinstance(report.get("findings"), list):
        raise GateError("shexli report must contain a findings array")
    findings = report["findings"]
    summary = report.get("summary")
    if not isinstance(summary, dict) or summary.get("finding_count") != len(findings):
        raise GateError("shexli summary finding_count does not match the findings array")

    allowed = baseline.get("findings")
    if not isinstance(allowed, dict):
        raise GateError("baseline must contain a findings object")

    finding_counts = Counter()
    evidence_counts = Counter()
    for finding in findings:
        if not isinstance(finding, dict):
            raise GateError("every shexli finding must be an object")
        rule_id = finding.get("rule_id")
        severity = finding.get("severity")
        evidence = finding.get("evidence")
        if not isinstance(rule_id, str) or not isinstance(severity, str):
            raise GateError("every finding needs string rule_id and severity fields")
        if not isinstance(evidence, list):
            raise GateError(f"{rule_id} has no valid evidence array")
        if rule_id not in allowed:
            raise GateError(
                f"new finding {rule_id} ({severity}): {finding.get('message', '')}"
            )
        # The only baselined error is the documented shexli 0.2.1 GNOME > 50
        # false positive. Any other error must be fixed, never allowlisted.
        if severity == "error" and rule_id != "EGO-M-004":
            raise GateError(f"non-baselinable analyzer error {rule_id}")
        rule_baseline = allowed[rule_id]
        if not isinstance(rule_baseline, dict):
            raise GateError(f"{rule_id} has an invalid baseline entry")
        if severity != rule_baseline.get("severity"):
            raise GateError(
                f"{rule_id} severity changed from "
                f"{rule_baseline.get('severity')!r} to {severity!r}"
            )
        required_versions = rule_baseline.get("required_shell_versions")
        if required_versions is not None and metadata["shell-version"] != required_versions:
            raise GateError(
                f"{rule_id} is baselined only for shell-version "
                f"{required_versions!r}, not {metadata['shell-version']!r}"
            )
        finding_counts[rule_id] += 1
        evidence_counts[rule_id] += len(evidence)

    for rule_id, count in finding_counts.items():
        rule_baseline = allowed[rule_id]
        max_findings = rule_baseline.get("max_findings")
        max_evidence = rule_baseline.get("max_evidence")
        if not isinstance(max_findings, int) or not isinstance(max_evidence, int):
            raise GateError(f"{rule_id} has invalid baseline limits")
        if count > max_findings:
            raise GateError(
                f"{rule_id} occurs {count} times; baseline allows {max_findings}"
            )
        if evidence_counts[rule_id] > max_evidence:
            raise GateError(
                f"{rule_id} has {evidence_counts[rule_id]} evidence entries; "
                f"baseline allows {max_evidence}"
            )

    return {
        rule_id: {
            "findings": finding_counts[rule_id],
            "evidence": evidence_counts[rule_id],
        }
        for rule_id in finding_counts
    }


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("report", help="JSON report produced by shexli --format json")
    parser.add_argument("metadata", help="metadata.json from the analyzed extension")
    parser.add_argument(
        "--baseline",
        default=Path(__file__).with_name("shexli_baseline.json"),
        type=Path,
        help="reviewed baseline JSON (defaults to the file next to this script)",
    )
    parser.add_argument("--analyzer-version", required=True)
    parser.add_argument("--analyzer-exit-code", required=True, type=int)
    args = parser.parse_args(argv)

    try:
        report = _load_json(args.report)
        metadata = _load_json(args.metadata)
        baseline = _load_json(args.baseline)
        accepted = evaluate(
            report,
            metadata,
            baseline,
            args.analyzer_version,
            args.analyzer_exit_code,
        )
    except GateError as error:
        print(f"shexli gate: FAIL: {error}", file=sys.stderr)
        return 1

    for rule_id, counts in accepted.items():
        print(
            f"shexli gate: reviewed baseline {rule_id}: "
            f"{counts['findings']} finding(s), {counts['evidence']} evidence entries"
        )
    print(
        f"shexli gate: PASS ({len(report['findings'])} reviewed finding(s), "
        "no new finding)"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
