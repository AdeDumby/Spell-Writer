import { useMemo, useState } from "react";
import Glyph from "../components/Glyph.jsx";
import Binary from "../components/Binary.jsx";
import ExportMenu from "../components/ExportMenu.jsx";
import { LAYOUTS, binaryOf, resolveColors, selectionFromParts, textsFromSpell } from "../lib/spell.js";
import { useStore } from "../store.jsx";

function SpellCard({ spell, onEdit, onDelete, onLayout }) {
  const colors = resolveColors(spell.parts, spell.colors);

  return (
    <article className="card spell">
      <div className="spell-top">
        <h3>{spell.name}</h3>
        <span className="muted">{new Date(spell.updatedAt).toLocaleDateString()}</span>
      </div>
      {(spell.school || spell.path) && (
        <div className="tags">
          {spell.school && <span className="school-tag">{spell.school}</span>}
          {spell.path && <span className="school-tag path-tag">{spell.path}</span>}
        </div>
      )}

      <Glyph parts={spell.parts} layout={spell.layout} colors={colors} className="glyph thumb" />
      <Binary parts={spell.parts} colors={colors} size="sm" />

      <ul className="chips">
        {(spell.texts ?? [])
          .filter((t) => t.value.trim())
          .map((t, i) => (
            <li key={`t${i}`} className="text-chip">
              <span className="muted">{t.category}</span> <i>{t.value}</i>
            </li>
          ))}
        {spell.parts.map((p, i) => (
          <li key={i} style={{ borderColor: colors[i] }}>
            <span className="muted">{p.category}</span> {p.field}
          </li>
        ))}
      </ul>

      {spell.preamble && <p className="preamble">{spell.preamble}</p>}
      {spell.notes && <p className="notes">{spell.notes}</p>}

      <div className="toolbar">
        <select value={spell.layout} onChange={(e) => onLayout(e.target.value)} aria-label="Representation">
          {Object.entries(LAYOUTS).map(([key, l]) => (
            <option key={key} value={key}>
              {l.label}
            </option>
          ))}
        </select>
        <button onClick={onEdit}>Open in Quill</button>
        <ExportMenu up getSpell={() => spell} />
        <button className="danger" onClick={onDelete}>
          Delete
        </button>
      </div>
    </article>
  );
}

export default function Spellbook() {
  const { data, setDraft, setPage, deleteSpell, patchSpell } = useStore();
  const [query, setQuery] = useState("");
  const [school, setSchool] = useState(""); // "" = every school
  const [path, setPath] = useState(""); // "" = every path

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = [...data.spells]
      .filter((s) => !school || s.school === school)
      .filter((s) => !path || s.path === path)
      .sort((a, b) => b.updatedAt - a.updatedAt);
    if (!q) return list;
    return list.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        (s.school ?? "").toLowerCase().includes(q) ||
        (s.path ?? "").toLowerCase().includes(q) ||
        s.notes.toLowerCase().includes(q) ||
        (s.preamble ?? "").toLowerCase().includes(q) ||
        (s.texts ?? []).some((t) => t.value.toLowerCase().includes(q)) ||
        binaryOf(s.parts).includes(q) ||
        s.parts.some((p) => p.field.toLowerCase().includes(q) || p.category.toLowerCase().includes(q))
    );
  }, [data.spells, query, school, path]);

  // Schools offered in the filter: the configured ones plus any that saved spells still carry.
  const schoolsInUse = useMemo(
    () => [...new Set([...data.schools, ...data.spells.map((s) => s.school)])].filter((x) => x && x.trim()),
    [data.schools, data.spells]
  );

  const pathsInUse = useMemo(
    () => [...new Set([...data.paths, ...data.spells.map((s) => s.path)])].filter((x) => x && x.trim()),
    [data.paths, data.spells]
  );

  const edit = (spell) => {
    const { selection, problems } = selectionFromParts(data.categories, spell.parts);
    if (
      problems > 0 &&
      !window.confirm(
        "The categories have changed since this spell was written. Anything that no longer matches will " +
          "fall back to its first field in the Quill. Open it anyway?"
      )
    ) {
      return;
    }
    setDraft({
      editingId: spell.id,
      name: spell.name,
      school: spell.school ?? "",
      path: spell.path ?? "",
      preamble: spell.preamble ?? "",
      notes: spell.notes,
      selection,
      texts: textsFromSpell(data.categories, spell),
      layout: spell.layout,
      colors: spell.colors,
    });
    setPage("quill");
  };

  const remove = (spell) => {
    if (window.confirm(`Delete “${spell.name}”? This can't be undone.`)) deleteSpell(spell.id);
  };

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h2>Spellbook</h2>
          <p className="hint">
            {data.spells.length} {data.spells.length === 1 ? "spell" : "spells"} written.
          </p>
        </div>
        <div className="toolbar">
          {schoolsInUse.length > 0 && (
            <select value={school} onChange={(e) => setSchool(e.target.value)} aria-label="Filter by school">
              <option value="">All schools</option>
              {schoolsInUse.map((x) => (
                <option key={x} value={x}>
                  {x}
                </option>
              ))}
            </select>
          )}
          {pathsInUse.length > 0 && (
            <select value={path} onChange={(e) => setPath(e.target.value)} aria-label="Filter by path">
              <option value="">All paths</option>
              {pathsInUse.map((x) => (
                <option key={x} value={x}>
                  {x}
                </option>
              ))}
            </select>
          )}
          <input
            className="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search name, element, binary…"
          />
          <button
            className="primary"
            onClick={() => {
              setDraft({ editingId: null, name: "", school: "", path: "", preamble: "", notes: "", selection: {}, texts: {}, layout: null, colors: null });
              setPage("quill");
            }}
          >
            New spell
          </button>
        </div>
      </header>

      {data.spells.length === 0 ? (
        <div className="empty card">
          <p>Your spellbook is empty.</p>
          <button className="primary" onClick={() => setPage("quill")}>
            Write your first spell
          </button>
        </div>
      ) : shown.length === 0 ? (
        <p className="hint">No spell matches{query ? ` “${query}”` : ""}{school ? ` in ${school}` : ""}{path ? ` on the path ${path}` : ""}.</p>
      ) : (
        <div className="grid">
          {shown.map((s) => (
            <SpellCard
              key={s.id}
              spell={s}
              onEdit={() => edit(s)}
              onDelete={() => remove(s)}
              onLayout={(layout) => patchSpell(s.id, { layout })}
            />
          ))}
        </div>
      )}
    </div>
  );
}
