# Third-party notices

`index.html` contains data derived from the works below. No third-party code is included; the QR encoder, the strength estimate and everything else in the page are written for this project.

## FrequencyWords (word counts)

The text dictionary (`TEXT_DICT_B64`) and the letter model (`TEXT_MODEL_B64`) are built from the word counts of [FrequencyWords](https://github.com/hermitdave/FrequencyWords) by Hermit Dave (OpenSubtitles 2018), content licensed [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). See `tools/build-dictionary.js` and `tools/build-text-model.js`.

## zxcvbn (common passwords)

The seed strength estimate (`SEED_LISTS_B64`, built by `tools/build-seed-lists.js`) uses 4,348 entries, with their rank, of the `passwords` frequency list of zxcvbn, read from its Python port (zxcvbn 4.5.0 on PyPI, file `zxcvbn/frequency_lists.py`). The estimate follows zxcvbn's approach and several of its guess formulas.

zxcvbn: Copyright (c) 2012-2016 Dan Wheeler and Dropbox, Inc. (<https://github.com/dropbox/zxcvbn>)
Python port: Copyright (c) 2016 Daniel Wolf (<https://github.com/dwolfhub/zxcvbn-python>)

Both are under the MIT license:

```
Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## EFF short wordlist #1 (passphrases)

The passphrase generator uses EFF's short wordlist #1 (1,296 words), by the Electronic Frontier Foundation, 2016, <https://www.eff.org/dice>, under a Creative Commons Attribution license. EFF's 2016 announcement links CC BY 3.0 US; EFF's site content is now under CC BY 4.0. Both ask only for attribution. Read here from xkcdpass 1.30.0 (`xkcdpass/static/eff-short`).
