"""Record a manually verified, already-published job. Does not upload media."""
import argparse
from pathlib import Path

from loops.common.factory_contract import ROOT, https_url, run_cli
from loops.common.factory_state import State


def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("--db",type=Path,default=ROOT/"state.db")
    p.add_argument("--job",required=True)
    p.add_argument("--verified-url",required=True)
    a=p.parse_args()
    if not https_url(a.verified_url):
        p.error("Supply the verified public HTTPS URL")
    state=State(a.db)
    try:
        state.record_posted(a.job,a.verified_url)
    finally:
        state.close()
    print("Recorded manual publication.")
    return 0


if __name__=="__main__":
    raise SystemExit(run_cli("record_posted",main))
