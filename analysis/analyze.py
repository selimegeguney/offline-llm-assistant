"""Benchmark analysis for the thesis.

Reads one or more CSV files exported from the app's Benchmark tab and produces
summary tables and figures in analysis/out/.

Usage:
    python analysis/analyze.py analysis/data/*.csv
"""

import sys
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402
import pandas as pd  # noqa: E402

OUT = Path(__file__).parent / "out"


def load(paths: list[str]) -> pd.DataFrame:
    df = pd.concat([pd.read_csv(p) for p in paths], ignore_index=True)
    df = df.drop_duplicates(subset=["run_id", "prompt_id", "lang", "repetition"])
    df["model"] = df["model_id"].str.rsplit("-", n=1).str[0]
    df["config"] = df["model"] + " " + df["quant"]
    return df


def summarize(df: pd.DataFrame) -> pd.DataFrame:
    """Mean ± std of the performance metrics per model/quant/device."""
    metrics = ["load_ms", "ttft_ms", "prompt_tps", "gen_tps", "total_ms"]
    g = df.groupby(["device", "config"])[metrics].agg(["mean", "std"]).round(1)
    g.columns = [f"{m}_{s}" for m, s in g.columns]
    g["n"] = df.groupby(["device", "config"]).size()
    return g.reset_index()


def by_language(df: pd.DataFrame) -> pd.DataFrame:
    """RQ5: does the prompt language change speed (tokenizer efficiency)?"""
    return (
        df.groupby(["config", "lang"])[["prompt_tokens", "gen_tps", "ttft_ms"]]
        .mean()
        .round(1)
        .unstack("lang")
    )


def plot_speed(summary: pd.DataFrame):
    s = summary.sort_values("gen_tps_mean")
    fig, ax = plt.subplots(figsize=(8, 0.5 * len(s) + 1.5))
    ax.barh(s["config"], s["gen_tps_mean"], xerr=s["gen_tps_std"].fillna(0), color="#2563eb")
    ax.set_xlabel("Üretim hızı (token/sn)")
    ax.set_title("Model ve quantization'a göre üretim hızı")
    fig.tight_layout()
    fig.savefig(OUT / "uretim_hizi.png", dpi=200)


def plot_ttft_vs_prompt(df: pd.DataFrame):
    fig, ax = plt.subplots(figsize=(7, 4.5))
    for cfg, d in df.groupby("config"):
        ax.scatter(d["prompt_tokens"], d["ttft_ms"], label=cfg, s=18)
    ax.set_xlabel("Prompt uzunluğu (token)")
    ax.set_ylabel("İlk token süresi (ms)")
    ax.set_title("Prompt uzunluğu ve ilk token gecikmesi")
    ax.legend(fontsize=8)
    fig.tight_layout()
    fig.savefig(OUT / "ttft_prompt.png", dpi=200)


def main():
    paths = sys.argv[1:] or [str(p) for p in (Path(__file__).parent / "data").glob("*.csv")]
    if not paths:
        sys.exit("CSV bulunamadı. Uygulamadan dışa aktarılan dosyaları analysis/data/ içine koyun.")
    OUT.mkdir(exist_ok=True)
    df = load(paths)
    summary = summarize(df)
    summary.to_csv(OUT / "ozet.csv", index=False)
    by_language(df).to_csv(OUT / "dil_karsilastirma.csv")
    plot_speed(summary)
    plot_ttft_vs_prompt(df)
    # Model outputs side by side, for manual / LLM-as-judge quality scoring.
    df[["config", "prompt_id", "lang", "repetition", "output"]].to_csv(OUT / "ciktilar.csv", index=False)
    print(summary.to_string(index=False))
    print(f"\nÇıktılar: {OUT}")


if __name__ == "__main__":
    main()
