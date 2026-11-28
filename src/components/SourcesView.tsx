import React, { useMemo, useState } from 'react';
import { BookOpen, Check, Edit3, Plus, Search, User } from 'lucide-react';
import type { FamilyTreeData, Person, SourceRecord } from '../types/familyTree.ts';

interface SourcesViewProps {
  data: FamilyTreeData;
  onSelectPerson: (personId: string) => void;
  onUpdateSource: (sourceId: string, patch: Partial<SourceRecord>) => void;
  onCreateSource: (draft: { abbr: string; title: string; bibliography?: string; text?: string }) => void;
}

function stripSimpleHtml(str: string): string {
  return str.replace(/<\/?(?:i|b|u|em|strong|br\s*\/?)>/gi, '');
}

export const SourcesView: React.FC<SourcesViewProps> = ({
  data,
  onSelectPerson,
  onUpdateSource,
  onCreateSource,
}) => {
  const [search, setSearch] = useState('');
  const [selectedSourceId, setSelectedSourceId] = useState<string | null>(
    Object.keys(data.sources)[0] || null,
  );
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState({ abbr: '', title: '', bibliography: '', text: '' });
  const [creating, setCreating] = useState(false);

  // Map sourceId -> citing people
  const citationsBySource = useMemo(() => {
    const map = new Map<string, { count: number; people: Map<string, Person> }>();
    const add = (sourceId: string, person?: Person) => {
      let entry = map.get(sourceId);
      if (!entry) {
        entry = { count: 0, people: new Map() };
        map.set(sourceId, entry);
      }
      entry.count++;
      if (person) entry.people.set(person.id, person);
    };

    for (const p of Object.values(data.people)) {
      const allCits = [
        ...p.nameCitations,
        ...p.citations,
        ...(p.birth?.citations || []),
        ...(p.death?.citations || []),
        ...(p.burial?.citations || []),
        ...p.residences.flatMap((r) => r.citations || []),
        ...p.events.flatMap((e) => e.citations || []),
      ];
      for (const c of allCits) add(c.sourceId, p);
    }
    for (const f of Object.values(data.families)) {
      for (const c of f.marriage?.citations || []) {
        if (f.husbandId && data.people[f.husbandId]) add(c.sourceId, data.people[f.husbandId]);
        if (f.wifeId && data.people[f.wifeId]) add(c.sourceId, data.people[f.wifeId]);
      }
    }
    return map;
  }, [data]);

  const sourcesList = useMemo(() => {
    const q = search.trim().toLowerCase();
    return Object.values(data.sources)
      .filter((s) =>
        q ? `${s.abbr} ${s.title} ${s.id}`.toLowerCase().includes(q) : true,
      )
      .sort((a, b) => (citationsBySource.get(b.id)?.count || 0) - (citationsBySource.get(a.id)?.count || 0));
  }, [data.sources, search, citationsBySource]);

  const activeSource = selectedSourceId ? data.sources[selectedSourceId] : undefined;
  const activeUsage = activeSource ? citationsBySource.get(activeSource.id) : undefined;

  const startEdit = (s: SourceRecord) => {
    setDraft({
      abbr: s.abbr,
      title: stripSimpleHtml(s.title),
      bibliography: stripSimpleHtml(s.bibliography || ''),
      text: s.text || '',
    });
    setEditing(true);
    setCreating(false);
  };

  return (
    <div className="flex h-full bg-[#F6F2EA]">
      {/* Left Source List */}
      <div className="flex w-80 shrink-0 flex-col border-r border-[#E2DACB] bg-[#FAF6EE] lg:w-96">
        <div className="border-b border-[#E5DEC9] p-4">
          <div className="flex items-center justify-between">
            <h1 className="font-display text-2xl font-bold text-[#1E2420]">Sources</h1>
            <button
              type="button"
              onClick={() => {
                setCreating(true);
                setEditing(false);
                setDraft({ abbr: '', title: '', bibliography: '', text: '' });
              }}
              className="inline-flex items-center gap-1 rounded-lg bg-[#2C5B46] px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-[#224837]"
            >
              <Plus className="h-3.5 w-3.5" /> New
            </button>
          </div>
          <div className="mt-2.5 flex items-center gap-2 rounded-lg border border-[#D8D0C2] bg-white px-2.5 py-1.5">
            <Search className="h-3.5 w-3.5 text-[#7D847E]" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search 56 sources..."
              className="w-full bg-transparent text-xs outline-none"
            />
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-2">
          {sourcesList.map((s) => {
            const usage = citationsBySource.get(s.id);
            const active = s.id === selectedSourceId && !creating;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => {
                  setSelectedSourceId(s.id);
                  setEditing(false);
                  setCreating(false);
                }}
                className={`mb-1 flex w-full items-start justify-between gap-2 rounded-xl px-3 py-2.5 text-left transition ${
                  active ? 'bg-[#2C5B46] text-white shadow-xs' : 'hover:bg-[#EFE9DC]'
                }`}
              >
                <div className="min-w-0">
                  <div className={`truncate text-xs font-semibold ${active ? 'text-white' : 'text-[#1E2420]'}`}>
                    {s.abbr}
                  </div>
                  <div className={`mt-0.5 text-[10px] ${active ? 'text-white/75' : 'text-[#7A827C]'}`}>
                    {usage?.people.size || 0} people · {usage?.count || 0} citations
                  </div>
                </div>
                <span
                  className={`shrink-0 font-mono-code text-[10px] ${active ? 'text-white/70' : 'text-[#8D938E]'}`}
                >
                  {s.id}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Right Source Detail / Editor */}
      <div className="min-h-0 flex-1 overflow-y-auto p-6">
        {creating || (editing && activeSource) ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (creating) {
                onCreateSource(draft);
                setCreating(false);
              } else if (activeSource) {
                onUpdateSource(activeSource.id, draft);
                setEditing(false);
              }
            }}
            className="mx-auto max-w-2xl space-y-4 rounded-2xl border border-[#DFD7C8] bg-[#FFFDF9] p-6 shadow-xs"
          >
            <h2 className="font-display text-2xl font-bold text-[#1E2420]">
              {creating ? 'New Source Record' : `Edit ${activeSource?.id}`}
            </h2>
            <div>
              <label className="block text-xs font-semibold text-[#4E5751]">Short Name (ABBR)</label>
              <input
                required
                value={draft.abbr}
                onChange={(e) => setDraft((d) => ({ ...d, abbr: e.target.value }))}
                className="mt-1 w-full rounded-lg border border-[#D8D0C2] bg-white px-3 py-2 text-sm outline-none focus:border-[#2C5B46]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#4E5751]">Full Title</label>
              <textarea
                rows={3}
                value={draft.title}
                onChange={(e) => setDraft((d) => ({ ...d, title: e.target.value }))}
                className="mt-1 w-full rounded-lg border border-[#D8D0C2] bg-white px-3 py-2 text-sm outline-none focus:border-[#2C5B46]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#4E5751]">Bibliography</label>
              <textarea
                rows={3}
                value={draft.bibliography}
                onChange={(e) => setDraft((d) => ({ ...d, bibliography: e.target.value }))}
                className="mt-1 w-full rounded-lg border border-[#D8D0C2] bg-white px-3 py-2 text-xs outline-none focus:border-[#2C5B46]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#4E5751]">Notes / Text</label>
              <textarea
                rows={3}
                value={draft.text}
                onChange={(e) => setDraft((d) => ({ ...d, text: e.target.value }))}
                className="mt-1 w-full rounded-lg border border-[#D8D0C2] bg-white px-3 py-2 text-xs outline-none focus:border-[#2C5B46]"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setCreating(false);
                  setEditing(false);
                }}
                className="rounded-lg border border-[#D8D0C2] px-4 py-1.5 text-xs font-medium text-[#4E5751]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="inline-flex items-center gap-1 rounded-lg bg-[#2C5B46] px-4 py-1.5 text-xs font-semibold text-white"
              >
                <Check className="h-3.5 w-3.5" /> Save Source
              </button>
            </div>
          </form>
        ) : activeSource ? (
          <div className="mx-auto max-w-3xl space-y-5">
            <div className="rounded-2xl border border-[#DFD7C8] bg-[#FFFDF9] p-6 shadow-xs">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2 text-xs text-[#6B736D]">
                    <BookOpen className="h-4 w-4 text-[#2C5B46]" />
                    <span className="font-mono-code">{activeSource.id}</span>
                    {activeSource.repositoryId && data.repositories[activeSource.repositoryId] && (
                      <span>
                        Repository: {data.repositories[activeSource.repositoryId].name}
                      </span>
                    )}
                  </div>
                  <h2 className="mt-1 font-display text-3xl font-bold text-[#1E2420]">
                    {activeSource.abbr}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => startEdit(activeSource)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#D8D0C2] bg-white px-3 py-1.5 text-xs font-medium text-[#37403A] hover:border-[#2C5B46] hover:text-[#2C5B46]"
                >
                  <Edit3 className="h-3.5 w-3.5" /> Edit
                </button>
              </div>

              <div className="mt-4 space-y-3 text-xs leading-relaxed text-[#464E49]">
                <div>
                  <div className="font-semibold text-[#6B736D] uppercase">Full Citation</div>
                  <p className="mt-1">{stripSimpleHtml(activeSource.title)}</p>
                </div>
                {activeSource.bibliography && (
                  <div>
                    <div className="font-semibold text-[#6B736D] uppercase">Bibliography</div>
                    <p className="mt-1">{stripSimpleHtml(activeSource.bibliography)}</p>
                  </div>
                )}
                {activeSource.text && (
                  <div>
                    <div className="font-semibold text-[#6B736D] uppercase">Text</div>
                    <p className="mt-1 whitespace-pre-wrap">{activeSource.text}</p>
                  </div>
                )}
              </div>
            </div>

            {/* Linked People */}
            <div className="rounded-2xl border border-[#DFD7C8] bg-[#FFFDF9] p-5 shadow-xs">
              <h3 className="mb-3 text-xs font-semibold tracking-wider text-[#646D67] uppercase">
                People citing this source ({activeUsage?.people.size || 0})
              </h3>
              <div className="flex flex-wrap gap-2">
                {[...(activeUsage?.people.values() || [])]
                  .sort((a, b) => a.fullName.localeCompare(b.fullName))
                  .map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => onSelectPerson(p.id)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2DACB] bg-[#FAF6EE] px-2.5 py-1.5 text-xs font-medium text-[#1E2420] transition hover:border-[#2C5B46] hover:text-[#2C5B46]"
                    >
                      <User className="h-3.5 w-3.5 text-[#6B736D]" />
                      {p.fullName}
                    </button>
                  ))}
                {(!activeUsage || activeUsage.people.size === 0) && (
                  <div className="text-xs text-[#7D847E]">No citations reference this source yet.</div>
                )}
              </div>
            </div>
          </div>
        ) : (
          <div className="py-20 text-center text-sm text-[#7D847E]">Select a source to inspect.</div>
        )}
      </div>
    </div>
  );
};
