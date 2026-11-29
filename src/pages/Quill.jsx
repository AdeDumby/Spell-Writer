import { useMemo, useState } from "react";
import Glyph from "../components/Glyph.jsx";
import Binary from "../components/Binary.jsx";
import ColorControls from "../components/ColorControls.jsx";
import ExportMenu from "../components/ExportMenu.jsx";
import {
  LAYOUTS,
  binaryOf,
  choiceCats,
  decodeBinary,
  isText,
  makeParts,
  makeTexts,
  resolveColors,
  toBin,
  uid,
  widthOf,
} from "../lib/spell.js";
import { useStore } from "../store.jsx";

export default function Quill() {
  const { data, draft, setDraft, saveSpell, resetDraft, setPage } = useStore();
  const { categories, spells } = data;

  const layout = draft.layout ?? data.defaultLayout;
  const parts = useMemo(() => makeParts(categories, draft.selection), [categories, draft.selection]);
  const binary = binaryOf(parts);
  const scheme = draft.colors ?? data.defaultColors;
  const colors = useMemo(() => resolveColors(parts, scheme), [parts, scheme]);
  // Colours belong to the choice categories (the ones drawn in the glyph); text categories have none.
  const colorById = Object.fromEntries(parts.map((p, i) => [p.categoryId, colors[i]]));
  const texts = useMemo(() => makeTexts(categories, draft.texts), [categories, draft.texts]);
  const existing = spells.find((s) => s.id === draft.editingId);

  const [showGaps, setShowGaps] = useState(true);
  const [decodeText, setDecodeText] = useState("");
  const [decodeError, setDecodeError] = useState("");

  const patch = (p) => setDraft((d) => ({ ...d, ...p }));

  const save = (asNew) => {
    const now = Date.now();
    const keepId = existing && !asNew;
    saveSpell({
      id: keepId ? existing.id : uid(),
      name: draft.name.trim() || `Spell ${spells.length + (keepId ? 0 : 1)}`,
      school: draft.school,
      path: draft.path,
      preamble: draft.preamble,
      notes: draft.notes,
      layout,
      colors: scheme,
      parts,
      texts,
      createdAt: keepId ? existing.createdAt : now,
      updatedAt: now,
    });
    resetDraft();
    setPage("spellbook");
  };

  const decode = () => {
    const result = decodeBinary(categories, decodeText);
    if (result.error) return setDecodeError(result.error);
    setDecodeError("");
    patch({ selection: result.selection });
  };

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h2>Quill</h2>
          <p className="hint">
            {existing ? `Editing “${existing.name}”` : "Write a new spell"} — pick a field for each
            category and the glyph is drawn as you go.
          </p>
        </div>
        <div className="toolbar">
          {(existing || draft.name || Object.keys(draft.selection).length > 0 || Object.values(draft.texts).some(Boolean)) && (
            <button onClick={resetDraft}>Clear</button>
          )}
          {existing && <button onClick={() => save(true)}>Save as new copy</button>}
          <button className="primary" onClick={() => save(false)}>
            {existing ? "Update spell" : "Save to Spellbook"}
          </button>
        </div>
      </header>

      <div className="two-col">
        <section className="card">
          <label className="stack">
            <span className="label">Name</span>
            <input
              value={draft.name}
              onChange={(e) => patch({ name: e.target.value })}
              placeholder={`Spell ${spells.length + 1}`}
            />
          </label>

          <label className="stack">
            <span className="label">School</span>
            <select value={draft.school} onChange={(e) => patch({ school: e.target.value })}>
              <option value="">— none —</option>
              {/* A school that was since removed from Settings stays selectable on spells that have it. */}
              {draft.school && !data.schools.includes(draft.school) && (
                <option value={draft.school}>{draft.school}</option>
              )}
              {[...new Set(data.schools.filter((x) => x.trim()))].map((x) => (
                <option key={x} value={x}>
                  {x}
                </option>
              ))}
            </select>
          </label>

          <label className="stack">
            <span className="label">Path</span>
            <select value={draft.path} onChange={(e) => patch({ path: e.target.value })}>
              <option value="">— none —</option>
              {draft.path && !data.paths.includes(draft.path) && <option value={draft.path}>{draft.path}</option>}
              {[...new Set(data.paths.filter((x) => x.trim()))].map((x) => (
                <option key={x} value={x}>
                  {x}
                </option>
              ))}
            </select>
          </label>

          <div className="selects">
            {categories.map((c) => {
              if (isText(c)) {
                // A free-text category (e.g. Pronunciation): written on the page, not part of the binary.
                return (
                  <label key={c.id} className="stack wide">
                    <span className="label">{c.name}</span>
                    <input
                      value={draft.texts[c.id] ?? ""}
                      onChange={(e) =>
                        setDraft((d) => ({ ...d, texts: { ...d.texts, [c.id]: e.target.value } }))
                      }
                      placeholder={`Write the ${c.name.toLowerCase()} in your own words…`}
                    />
                  </label>
                );
              }
              const idx = Math.min(draft.selection[c.id] ?? 0, c.fields.length - 1);
              const w = widthOf(c);
              return (
                <label key={c.id} className="stack">
                  <span className="label" style={{ color: colorById[c.id] }}>
                    {c.name}
                  </span>
                  <select
                    value={idx}
                    onChange={(e) =>
                      setDraft((d) => ({
                        ...d,
                        selection: { ...d.selection, [c.id]: Number(e.target.value) },
                      }))
                    }
                  >
                    {c.fields.map((f, i) => (
                      <option key={i} value={i}>
                        {toBin(i, w)} · {f}
                      </option>
                    ))}
                  </select>
                </label>
              );
            })}
          </div>

          <label className="stack">
            <span className="label">Preamble</span>
            <textarea
              rows={3}
              value={draft.preamble}
              onChange={(e) => patch({ preamble: e.target.value })}
              placeholder="A few words that open the page, right under the title…"
            />
          </label>

          <label className="stack">
            <span className="label">Description</span>
            <textarea
              rows={5}
              value={draft.notes}
              onChange={(e) => patch({ notes: e.target.value })}
              placeholder="The full account: incantation, cost, side effects…"
            />
          </label>
        </section>

        <section className="card">
          <Binary parts={parts} colors={colors} />
          <div className="toolbar">
            <div className="seg">
              {Object.entries(LAYOUTS).map(([key, l]) => (
                <button
                  key={key}
                  className={key === layout ? "on" : ""}
                  onClick={() => patch({ layout: key })}
                >
                  {l.label}
                </button>
              ))}
            </div>
            <label className="check">
              <input
                type="checkbox"
                checked={showGaps}
                onChange={(e) => setShowGaps(e.target.checked)}
              />
              show gaps
            </label>
            <ExportMenu
              getSpell={() => ({
                name: draft.name.trim() || `Spell ${spells.length + (existing ? 0 : 1)}`,
                preamble: draft.preamble,
                notes: draft.notes,
                layout,
                colors: scheme,
                parts,
                texts,
                showGaps,
                updatedAt: Date.now(),
              })}
            />
          </div>

          <div className="colors-row">
            <div className="colors-head">
              <span className="label">Colours</span>
              {draft.colors && (
                <button className="link" onClick={() => patch({ colors: null })} title="Use the default from Settings">
                  Use default
                </button>
              )}
            </div>
            <ColorControls scheme={scheme} categories={choiceCats(categories)} onChange={(colors) => patch({ colors })} />
          </div>

          <Glyph parts={parts} layout={layout} colors={colors} showGaps={showGaps} />

          <div className="decode">
            <input
              value={decodeText}
              onChange={(e) => setDecodeText(e.target.value)}
              placeholder={`Paste ${binary.length} bits to decode a spell`}
              spellCheck={false}
            />
            <button onClick={decode}>Decode</button>
          </div>
          {decodeError && <p className="err">{decodeError}</p>}
        </section>
      </div>
    </div>
  );
}
