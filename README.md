# Still Signed

**A picture leaves the studio with a signed record of who made it. Three copies later the record is gone. This shows which step dropped it.**

**[Open the live demo](https://rbbtz.github.io/still-signed/)**

![A dark contact sheet of four copies of a painting, marked by hand where the record was lost](docs/screenshot.png)

The painting is Wheat Field with Cypresses by Vincent van Gogh, 1889, from The Met's open access collection. I signed this copy with a public test certificate. The museum did not sign or alter it.

---

## The problem

Content Credentials are signed records inside a picture that say who made it and how. Laws on labeling AI content [took effect in August 2026](https://newsletter.ai-frontiers.org/p/ai-content-must-now-carry-a-label) in the EU and California, so more pictures now carry them.

The record is fragile. A resize, a website upload or an image service can remove it without a warning. Most checkers look at one file and say whether it is signed. They do not say who lost the record.

## Who it is for

**Primary user:** a digital asset manager at a museum, publisher or brand.

**Job to be done:** when a picture turns up without its record, tell me which step dropped it, so I can fix that step.

## What it does

| Feature | Why it is there |
|---|---|
| Follows one picture through every copy | The loss happens between files, so one file cannot show it |
| Tests the signature and the picture separately | A record can be present and no longer match the picture |
| Tracks creator, credit, rights and description too | These older fields are often lost in the same step |
| Names the step and writes the note | The fix usually belongs to another team or vendor |
| Reads the files in the browser | Unpublished pictures should not be uploaded to check them |

## What it tests

1. Every statement in the record still matches its fingerprint.
2. The signature covers those statements.
3. The picture is the one that was signed.

I wrote the reader from the published format, with no outside code. It gave the right answer on all 25 public C2PA test pictures I ran. It also agreed with the official C2PA library on the four samples.

## Why it looks this way

It is a photographer's contact sheet marked in grease pencil. Editors used that sheet to follow a picture from the shoot to the page, which is the job here.

The colors come from one set in _A Dictionary of Color Combinations_, which Sanzo Wada began in the 1930s. Every project of mine uses the same set.

## Limits

- **It does not check whether to trust the signer.** Anyone can sign a file. A signature that holds means the file is unchanged, not that its claims are true.
- A missing record proves nothing about a picture. Most files never had one.
- When a file was built from other signed files, it names them but does not test their records again.
- It does not look for invisible watermarks.

## How I would measure it

These are proposed measures. The project has not been tested with users yet.

- **Outcome:** share of published pictures that still carry their record
- **Leading signal:** steps in the publishing chain that have been tested
- **Guardrail:** pictures wrongly reported as altered

## Data

The picture is [Wheat Field with Cypresses](https://www.metmuseum.org/art/collection/search/436535), public domain. [`scripts/make_sample.py`](scripts/make_sample.py) builds the four copies.

## Run it

Download the folder and open `index.html`. There is nothing to install. Run the tests with Node 20 or later:

```
npm test
```

## About

I'm [Rob Betz](https://github.com/rbbtz), a product manager in Brooklyn. This is an independent project and is not connected to The Met or the C2PA.

MIT License.
