# Smart Chess Trainer · English demo

You can try the same chess review and puzzle workflow in English. The language selector stays in the page header. It keeps your choice after a refresh.

## Run locally

Install Node.js 26 with npm. Open a terminal in the project folder and enter:

```sh
npm ci
npm run dev
```

Open <http://127.0.0.1:5184> and choose **English** from **Language / Мова**. The local demo works without an account. Keep the terminal open while you test.

## Try a missed mate and two puzzles

1. Open **Import**, choose **Games**, paste the game below, select **White**, and click **Import and analyse**.
2. In the game review, use **Go to end**. White's last move, `4.Qd1??`, missed a mate in one. Open **Exercises** and find the mating move from the same position.
3. Open **Import → Puzzle book (PGN)**. In the course-based checkout select `docs/LICHESS_DEMO_2.pgn`. In the public demo checkout select `demo/lichess-mate-in-one.pgn`. Click **Import puzzle book**. In **Exercises**, choose **From books** and try both new positions.

```pgn
1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 4. Qd1 *
```

The language selector covers the demo navigation, import, core review controls and trainer. Some analysis explanations and screens beyond this route may still appear in Ukrainian.

## Send feedback

Please tell me your browser and operating system and which step you reached. If a label felt unclear, quote it and say what you expected it to do. If the app failed, send the error text or a screenshot with personal details cropped out.
