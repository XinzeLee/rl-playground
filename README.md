# RL Reward Function Playground

Train a reinforcement learning controller for a simulated buck converter. Change the reward and compare the output voltage, inductor current and duty cycle against a controller you saved with **Freeze**.

[![Buck converter at 12 V input and 9 V reference with the reward curve and the responses after 200 and 1,000 training episodes](assets/rl-buck.png)](assets/rl-buck.png)

**Try the comparison above.** Choose **Reward shape**, **Squared error** and training seed **42**. Click **+200**, then **Freeze**. Click **+200** four more times. In this run, the fraction of the final 0.6 ms spent within ±0.2 V of 9 V rose from 0% to 100%. Try seed **7** to see how much the result depends on the training run.

## Run offline

Download [RL-Reward-Playground.html](RL-Reward-Playground.html) and open it in a modern browser. The file contains the entire simulation and trains the controller on your computer.

## Classroom walkthrough

1. **Reward shape** — Start with +200, freeze the output, then change squared error to absolute error or the ±0.2 V band. Notice that the curve and scores change immediately. Press +200 again to train the new controller. Compare the resulting voltage errors.
2. **Weights and scales** — This preset sets the current weight to 1. Inspect a high-current sample, switch Normalize off and look for clipping. Compare the current contribution with the voltage penalty. Repeat training on each scale.
3. **Fast or smooth?** — This preset uses a duty weight of 150. Freeze the trained controller and try 0 and 5000. Compare time to 90%, voltage RMSE and RMS duty change. Keep the seed and episode count fixed. Repeat with another seed to check variability.

Use the time slider or hover over a waveform to see the applied action, voltage error, current and reward at that sample. The reward curve varies voltage error from −3 to 3 V while holding the other two quantities fixed. Its marker appears when the selected error is in range. The bars divide the raw cost among terms. Clipping applies to their sum. Weight sliders use finer spacing near zero. Enter a precise value in the adjacent number field.

Reset clears training and retains the controls and frozen comparison. Reset conditions restores the 12 V input, 9 V reference and 0.12 V initial voltage. Changing an experiment restores its reward settings. Changes to the reward, training seed or operating point pause training. The displayed policy is evaluated with the new settings until the next training command starts a fresh run. Frozen policies are evaluated at the same displayed operating point.

## Model

Adapted from the [course DQN notebook](https://github.com/XinzeLee/Fundamentals_of_AI_for_PE/blob/main/7_Reinforcement_Learning/RL_buck_control.ipynb). The interface follows [Neural Network Playground](https://github.com/XinzeLee/nn-playground).

- Ideal averaged buck, 120 µH, 220 µF, 2 Ω. Forward Euler, 240 × 5 µs. Nine duty increments (−0.04 through 0.04 in steps of 0.01), clipped duty [0.06, 0.92], current [0, Is] and voltage [0, Vin]. Is = 1.5 × 0.92 × Vin / R.
- To isolate reward effects, this version trains at the selected fixed operating point. It omits randomized resets, noise and early termination. The initial current is V₀/R and duty starts at Vref/Vin. With tied action values the controller holds duty. Training at one point does not demonstrate generalization or hardware safety.
- The squared, normalized preset uses the notebook's reward with voltage error in volts. Normalize scales only duty change by 0.86 and current by Is. The formula shows the terms before clipping to [−50, 0]. Raw current penalties can saturate the reward.
- Browser DQN uses a 3–4–9 ReLU network with relative voltage, capacitor current and relative duty. Reference fraction and input voltage are constant during a run. The hidden units start as two pairs with opposite signs. All weights are trained. Each episode collects 240 transitions before updating. Replay capacity is 6,000 transitions. The first three episodes fill replay, then training uses six batches of eight per episode. The 16-step Double DQN target uses γ = 0.99, reward divided by 100 for optimization, hard target sync every 60 updates, Huber loss and Adam at 0.006. Exploration probability is 0.04 + 0.85 exp(−episode / 32). Randomness uses a seeded 32-bit linear congruential generator.
- Episode return sums the exploratory trajectory's clipped rewards. Output selects the highest discounted return among greedy checkpoints, including the initial hold. An unchanged output can mean the learner has yet to beat that baseline. Compare physical metrics across objectives. RMSE and RMS ΔD cover all 240 applied steps. Time to 90% measures the first crossing in either direction, including overshoot. A dash means no crossing or no change requested.

## Experiments and performance

Read the [five-page study](output/Reward-design-study.pdf) or [HTML edition](output/Reward-design-study.html). For a walkthrough of all three experiments, see the [interactive demonstration](output/demonstration/Reward-demonstration.html) or its [PDF](output/demonstration/Reward-demonstration.pdf). Download the HTML files to use the controls offline.

On the study machine, repeated +200 runs took 6.25 ms versus 747.05 ms at the median in Chrome. The first click took 12.70 ms versus 747.30 ms. This is a speedup for a fixed episode count, with a smaller model and reduced optimizer budget. It does not measure time to equal policy quality. The training seed controls exploration and replay selection. There are no stored policies or training traces in the app.

**Check convergence.** At 200 episodes the compact controller sometimes tracks less accurately near the reference than the original. For the four UI seeds at startup, median in-band occupancy for squared error was 5.8% for the compact version and 56.3% for the original. Press +200 five times without changing settings to reach 1,000 episodes. The compact median then reached 95.0%. The band indicator counts the last 120 samples inside ±0.2 V.

### Reproduce the study

Use Node.js 24 in the project directory. The first two commands need no packages. The browser checks and report scripts use Playwright 1.62.1 and Chrome.

```sh
npm test
node study/run.cjs
node study/browser-check.cjs
node study/report.cjs
```

To rebuild the classroom demonstration, run `node study/demonstrate.cjs` first to capture the waveforms, then `node study/evidence.cjs` to embed them in the interactive report. The intermediate PNGs stay local.

The report reads the original controller's recorded results from `study/reference-runs.csv` and `study/timings.json`. Rerunning the original controller requires the local archive in `.legacy/study/reference/`. Only that checkout can run `node study/run.cjs --reference` and `node study/perf.cjs`. These commands overwrite the baseline data. Timings depend on the machine, browser and system load.

The scripts regenerate results in place. Recheck the report's conclusions if you change the study. Browser checks use the standalone file, so rebuild it after editing the app.

- `study/runs.csv` contains 672 runs, using three initial voltages, seven rewards and 32 paired seeds. `study/extended.csv` repeats the startup cases with 1,000 episodes. The first 200 episodes of those deterministic runs are identical to the shorter runs.
- `study/reference-runs.csv` contains 28 original-network controls. `study/traces.csv` contains the 240 post-action samples per reward at startup with seed 7. The plotted voltage, current, time, duty and delta use V, A, ms and dimensionless fractions. The duty penalty uses the realized change. The component columns in the traces are negative reward contributions.
- `study/timings.json` stores paired latencies in milliseconds. Each speedup in the report divides the baseline median by the compact median. The browser measurement starts with +200 dispatch and ends after the script updates the output and re-enables the button. It excludes page load and compositor latency. The new worker starts at page load and processes no training work until requested. Each timed run resets the learner.
- Experiments train and evaluate at the same operating point. The calibration of the compact network included exploratory runs on the UI seeds. These examples are descriptive. A study with students would be needed to evaluate learning outcomes.

## Verification

Run `npm test` with Node.js 24. No packages are required. Tests cover rewards, normalization, bounds, equilibrium, reproducibility, policy learning, frozen weights and rescoring.

For a portable classroom copy, run `node standalone.cjs` in this folder. It creates `RL-Reward-Playground.html`. An optional destination path can be supplied. Existing files are protected from overwriting.
