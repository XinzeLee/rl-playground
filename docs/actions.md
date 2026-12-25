# Set up GitHub Actions for RL Playground

The two workflows are independent. Start with Pages. The playground works without the traffic badges.

## 1. Publish the playground

1. Open [Settings → Pages](https://github.com/XinzeLee/rl-playground/settings/pages). Under **Build and deployment**, set **Source** to **GitHub Actions**. The workflow is already in this repository.
2. Open [Test and deploy to GitHub Pages](https://github.com/XinzeLee/rl-playground/actions/workflows/pages.yml). Click **Run workflow**, choose **main**, then click **Run workflow** again.
3. Open the run and check that both **build** and **deploy** finish successfully. If **deploy** is skipped, check the Pages source and start a new run on **main**.
4. Open [RL Playground](https://xinzelee.github.io/rl-playground/). Click **+200** and check that the episode counter reaches **000,200**.

Pull requests to `main` run the tests. Pushes to `main` also deploy the app once Pages is enabled. Only the five files needed by the browser go into the Pages artifact. The offline HTML, study data and reports stay in the repository.

See GitHub’s [Pages source settings](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site) and [manual workflow instructions](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/manually-run-a-workflow).

## 2. Turn on clone statistics

1. Create a [fine-grained personal access token](https://github.com/settings/personal-access-tokens/new) with **XinzeLee** as the resource owner. Set an expiration date. Under **Only select repositories**, choose **rl-playground**.
2. Under **Repository permissions**, grant **Administration → Read-only**. GitHub requires this permission for the [clone traffic endpoint](https://docs.github.com/en/rest/metrics/traffic#get-repository-clones). The token only reads traffic. The workflow uses GitHub’s built-in token for the commit.
3. Open [Settings → Secrets and variables → Actions](https://github.com/XinzeLee/rl-playground/settings/secrets/actions). Click **New repository secret**, name it `TRAFFIC_STATS_TOKEN`, paste the token into **Secret** and save it. Keep the token out of chat, source files and logs.
4. Open [Update clone statistics](https://github.com/XinzeLee/rl-playground/actions/workflows/update-clone-stats.yml) and run it on **main**. Refresh the [README](../README.md) and check that both badges show numbers. The first run creates `.github/clone-history.json` using this repository’s traffic.

Updates run on Tuesdays at 06:17 UTC. GitHub supplies a rolling 14-day window. The total combines daily counts without adding overlapping days twice. The unique count covers the latest 14 days. Renew the secret before it expires to avoid gaps.

## If a run fails

- **No Run workflow button** — Open a workflow by name and confirm you have write access. Check [Actions settings](https://github.com/XinzeLee/rl-playground/settings/actions) if workflows are disabled.
- **Traffic API returns 401, 403 or 404** — Check the secret name, expiration date, repository selection and Administration read permission. See GitHub’s [repository secrets guide](https://docs.github.com/en/actions/how-tos/write-workflows/choose-what-workflows-do/use-secrets).
- **Statistics commit is rejected** — Check whether a repository rule blocks the Actions bot from pushing to `main`. The workflow requests `contents: write` only for the statistics update.
