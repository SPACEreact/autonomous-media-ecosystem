# Finance look proof: paper payslip

Two matched six-second, silent, 9:16 previews compare a plain graphic to an original folding card. The goal is clarity, not more motion. The staged numbers are illustrative: ₹3,000 starting, ₹2,400 paid out, ₹600 withheld. This is not a tax calculation or an episode approved for publishing.

## Run

From the repo root, use Python 3, Pillow, FFmpeg, and DejaVu or compatible Windows fonts:

```sh
python channels/04_finance_wealth/films/paper_payslip/render.py --check --out-dir scratch/paper-payslip
```

The script writes two PNG stills, two 540×960 clips at 24 fps, and a phone-ready **comparison.mp4** (flat first, paper second). Use `--font-dir` if needed. It does not modify or call the live Finance engine. No media API, plug-in, or third-party asset is used; [Papercraft](https://github.com/xikhar/papercraft) is a technique reference.

## Compare

Both treatments use the same layout, copy, amount placement, reveal timing, and context. The paper version animates two panels around center hinges; the flat version uses unchanged panels. The final labels stay upright in both. The automated checks cover arithmetic, deterministic frames, matching content outside the treatment area, and distinct motion. They do not establish viewer preference.

Show just one version per viewer at phone size with no audio, alternating which one is shown first among viewers. Ask how much was paid out, how much was withheld, and what the starting amount was. If the fold obscures or delays the answer, simplify it or keep the plain graphic. Promote it to a studio recipe only after founder approval.
