"""Jednorazowe badanie (gałąź robocza, nie do scalenia): Gemini ogląda filmy Krafera i opisuje jego metodę."""
import os, sys, time
sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "..", "scripts", "cowen"))
import analyze

PROMPT = """Watch this ENTIRE video (picture and sound). The author, Krafer, builds AI models that predict Bitcoin price.
I need to understand his method precisely. Report ONLY what is said or visible, with timestamps [mm:ss], and quote key sentences verbatim.
If something is not stated, write "not stated". Do not guess and do not fill gaps with general knowledge.
Cover:
1. Summary (5 sentences).
2. Input data: which market, timeframe, features, indicators, any macro/on-chain/order book data, number of samples, date range.
3. Preprocessing and normalisation, how a sample is built (window length, what is the target).
4. Model: architecture, layers, parameters, library, loss, training time, hardware. Any code visible on screen: copy it.
5. Output: what exactly is predicted, how many candles ahead, is a probability shown.
6. Testing: how accuracy is measured, number of trials, train/test split, baseline, fees, all numbers and results.
7. Failures, limits and lessons he admits.
8. Claims he makes without evidence.
9. Ideas about WHY price moves or patterns form (order book, liquidity, psychology, cycles, macro).
10. Quotes: 8-15 most important verbatim quotes with timestamps."""

key = os.environ["GEMINI_API_KEY"]
models = analyze.pick_models(key)
for vid in os.environ["FILMY"].split():
    print(f"\n=====FILM {vid}=====", flush=True)
    try:
        r = analyze.gemini(f"https://www.youtube.com/watch?v={vid}", key, models, prompt=PROMPT, as_json=False)
        print("model:", r["_model"]); print(r["text"], flush=True)
    except Exception as e:
        print("BŁĄD:", str(e)[:300], flush=True)
    time.sleep(20)
