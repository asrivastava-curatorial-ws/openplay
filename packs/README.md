# OpenPlay puzzle packs

> Looking for **game packs** — whole games you write yourself? They live in [`games/`](games) and are described in [docs/GAME-PACKS.md](../docs/GAME-PACKS.md).


A pack adds your own content to a game: crossword words and clues (English or Hindi), a Word
Search theme, Cryptogram quotations, Sudoku puzzles or Nonogram pictures.

**Settings → Puzzle packs → Import pack…** reads a `.json` or `.txt` file. Every item is checked
as it is added (a Sudoku must have exactly one solution, picture rows must be the same length,
and so on). Anything that cannot be used is skipped and counted. Packs are stored on the device
and work offline; remove them from the same screen.

| Kind | Used by | Each item |
|---|---|---|
| `crossword` | Crossword (option *Words*) | a word of 3–15 letters A–Z and its clue |
| `hindi-crossword` | Hindi Crossword (option *Words*) | a word in Devanagari and its clue |
| `words` | Word Search (a new *Theme*) | a word of 3–12 letters A–Z |
| `quotes` | Cryptogram (option *Quotations*) | a quotation and who said it |
| `sudoku` | Sudoku (option *Puzzles*) | 81 characters, row by row, `.` or `0` for empty |
| `nonogram` | Nonogram (*Puzzle → My pictures*) | a picture: equal-length rows of `.` and letters |

## Text files

Optional header lines name the pack and say what it holds; lines starting with `#` are comments.

```
# name: Indian Rivers
# kind: words
GANGA
YAMUNA
```

- **Words and clues, quotations:** one per line, the two parts separated by an em dash (`—`),
  ` - `, `: ` or a tab — `ATOM — Smallest unit of a chemical element`.
- **Sudoku:** one puzzle per line of 81 characters.
- **Nonogram:** pictures are blocks of rows separated by a blank line. A block may start with
  `name: Cat` and colour lines such as `g = #8b949e`. In the rows, `.` is empty, a letter is a
  filled square in that letter's colour and `#` is filled in a default colour.

If a text file has no `# kind:` line, OpenPlay guesses from what it contains.

## JSON files

```json
{
  "openplay-pack": 1,
  "name": "Science Museum",
  "kind": "crossword",
  "items": [["ATOM", "Smallest unit of a chemical element"], ["LENS", "Curved glass that bends light"]]
}
```

`items` is a list of `[word, clue]` pairs (crossword kinds), `[quotation, author]` pairs
(quotes), strings (words, sudoku) or `{ "name": "Cat", "rows": ["g..g", "gggg"], "colors": { "g": "#8b949e" } }`
objects (nonogram).

## Samples in this folder

- `indian-rivers.txt` — a Word Search theme
- `science-museum.json` — crossword words and clues
- `hindi-fal-sabzi.txt` — Hindi crossword words and clues (fruit and vegetables)
- `science-quotes.txt` — Cryptogram quotations
- `sudoku-starter.txt` — six Sudoku puzzles, easy to expert
- `nonogram-animals.txt` — three Nonogram pictures

Please only share packs with content you are free to share.
