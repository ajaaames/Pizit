import { useEffect, useRef, useState } from "react";
import { Button, Callout, Heading, Sheet, Spinner, toast } from "@plop-ui/react";
import { restoreGame } from "../../game";
import { ACCEPT_ATTR, decodeFile, decodeUrl, ImageError, sizeOf } from "../../image/image";
import { PRESET_GROUPS, PRESETS, type Preset } from "../../presets";
import { clearGame, loadGame, type SaveRecord } from "../../storage/db";
import { useApp } from "../../store";
import { formatTime } from "../../timer/timer";
import { PuzzleIcon, UploadIcon } from "../icons";

export function Home() {
  const pickImage = useApp((s) => s.pickImage);
  const startGame = useApp((s) => s.startGame);
  const [save, setSave] = useState<SaveRecord | null>(null);
  const [thumb, setThumb] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let url: string | null = null;
    let alive = true;
    loadGame().then((rec) => {
      if (!alive || !rec || rec.puzzle.completed) return;
      url = URL.createObjectURL(rec.image);
      setSave(rec);
      setThumb(url);
    });
    return () => {
      alive = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, []);

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    setBusy("upload");
    try {
      const bmp = await decodeFile(file);
      const { width, height } = sizeOf(bmp);
      const title = file.name.replace(/\.[^.]+$/, "") || "My photo";
      pickImage({ source: bmp, width, height, title });
    } catch (e) {
      setError(e instanceof ImageError ? e.message : "Something went wrong reading that photo.");
    } finally {
      setBusy(null);
    }
  };

  const handlePreset = async (p: Preset) => {
    setError(null);
    setBusy(p.id);
    try {
      const img = await decodeUrl(p.url);
      const { width, height } = sizeOf(img);
      pickImage({ source: img, width, height, title: p.title });
    } catch (e) {
      setError(e instanceof ImageError ? e.message : "Couldn't open that picture.");
    } finally {
      setBusy(null);
    }
  };

  const handleContinue = async () => {
    if (!save) return;
    setBusy("continue");
    try {
      startGame(await restoreGame(save));
    } catch {
      toast.error("That saved puzzle couldn't be opened.");
      await clearGame();
      setSave(null);
    } finally {
      setBusy(null);
    }
  };

  const handleDiscard = async () => {
    await clearGame();
    setSave(null);
    toast("Saved puzzle removed");
  };

  const placed = save ? save.puzzle.groups.filter((g) => g.pieces.length > 1).reduce((n, g) => n + g.pieces.length, 0) : 0;
  const total = save ? save.puzzle.cols * save.puzzle.rows : 0;

  return (
    <main className="mx-auto flex w-full max-w-5xl flex-col gap-10 px-4 pb-16 pt-10 sm:px-8 sm:pt-14">
      <header className="flex flex-col gap-3">
        <div className="flex items-center gap-3 text-[var(--plop-on)]">
          <PuzzleIcon />
          <span className="text-sm font-semibold uppercase tracking-[0.2em]">Pizit</span>
        </div>
        <Heading level={1}>Piece it together</Heading>
        <p className="m-0 max-w-xl text-lg text-[var(--plop-on-soft)]">
          Turn a photo into a real jigsaw. Drag pieces, feel them click, take your time.
        </p>
      </header>

      {save && (
        <Sheet tape="mint" tilt={-0.6} className="p-5">
          <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-center">
            {thumb && <img src={thumb} alt="" className="h-24 w-32 rounded-md object-cover shadow-sm" />}
            <div className="flex-1">
              <h2 className="m-0 text-xl font-bold">Continue “{save.title}”</h2>
              <p className="m-0 mt-1 opacity-80">
                {placed} of {total} pieces connected
                {save.timer.mode !== "none" && ` · ${formatTime(save.timer.elapsedMs)} played`}
              </p>
            </div>
            <div className="flex gap-3">
              <Button variant="mint" buddy="peek" loading={busy === "continue"} onClick={handleContinue}>
                Continue
              </Button>
              <Button variant="plain" size="sm" onClick={handleDiscard}>
                Discard
              </Button>
            </div>
          </div>
        </Sheet>
      )}

      {error && (
        <Callout tone="error" title="Hmm, that didn't work" role="alert">
          {error}
        </Callout>
      )}

      <section aria-labelledby="upload-heading">
        <Sheet tape="mustard" tilt={0.4} className="p-0">
          <div
            className={`flex flex-col items-center gap-4 rounded-md border-2 border-dashed px-6 py-10 text-center transition-colors ${dragOver ? "border-[var(--plop-ink)] bg-[rgba(40,72,216,0.06)]" : "border-[rgba(40,72,216,0.35)]"}`}
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragOver(false);
              handleFile(e.dataTransfer.files[0]);
            }}
          >
            <h2 id="upload-heading" className="m-0 text-2xl font-bold">
              Use your own photo
            </h2>
            <p className="m-0 max-w-md opacity-80">Drop a JPG, PNG or WebP here, or choose one. Your photo stays on this device.</p>
            <Button size="lg" iconLeft={<UploadIcon />} loading={busy === "upload"} onClick={() => fileRef.current?.click()}>
              Choose photo
            </Button>
            <input
              ref={fileRef}
              type="file"
              accept={ACCEPT_ATTR}
              className="visually-hidden"
              tabIndex={-1}
              onChange={(e) => {
                handleFile(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
          </div>
        </Sheet>
      </section>

      <section aria-labelledby="preset-heading" className="flex flex-col gap-5">
        <Heading level={2} id="preset-heading">
          Or pick one of ours
        </Heading>
        {PRESET_GROUPS.map((group) => (
          <div key={group} className="flex flex-col gap-3">
            {PRESET_GROUPS.length > 1 && <h3 className="m-0 text-lg font-bold text-[var(--plop-on)]">{group}</h3>}
            <ul className="m-0 grid list-none grid-cols-2 gap-5 p-0 sm:grid-cols-3 lg:grid-cols-4">
              {PRESETS.filter((p) => p.group === group).map((p, i) => (
                <li key={p.id}>
                  <button
                    type="button"
                    onClick={() => handlePreset(p)}
                    disabled={busy !== null}
                    className="group relative w-full cursor-pointer rounded-lg border-0 bg-transparent p-0 text-left text-[var(--plop-on)] disabled:cursor-wait"
                    style={{ transform: `rotate(${[-1.2, 0.8, -0.4, 1.1][i % 4]}deg)` }}
                  >
                    <span className="block overflow-hidden rounded-lg border-[3px] border-[var(--plop-paper)] bg-[var(--plop-paper)] shadow-[3px_4px_0_rgba(40,72,216,0.18)] transition-transform duration-200 group-hover:-translate-y-1 group-hover:rotate-1 group-focus-visible:outline group-focus-visible:outline-3 group-focus-visible:outline-[var(--plop-focus)]">
                      <img src={p.url} alt="" loading="lazy" className="aspect-[4/3] w-full object-cover" />
                    </span>
                    <span className="mt-2 flex items-center gap-2 font-semibold">
                      {p.title}
                      {busy === p.id && <Spinner size="sm" label="Opening" />}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </section>

      <footer className="text-sm opacity-70">
        Saves live in this browser only. Clearing site data removes them.
      </footer>
    </main>
  );
}
