import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import api from '../services/api.js';

interface Candidate {
  title: string;
  titleSlug: string;
  timestamp: string;
}

interface SyncDialogProps {
  onClose: () => void;
  onImported: (count: number) => void;
}

export function SyncDialog({ onClose, onImported }: SyncDialogProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const preview = useQuery({
    queryKey: ['sync-preview'],
    queryFn: async () => (await api.get<{ problems: Candidate[] }>('/sync/preview')).data.problems,
    staleTime: 0,
  });
  const importProblems = useMutation({
    mutationFn: async () => (await api.post('/sync', { selectedSlugs: selected })).data,
    onSuccess: (data) => onImported(data.newProblemsCount),
  });

  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  const candidates = preview.data ?? [];
  const toggle = (slug: string) => {
    setSelected((current) => current.includes(slug)
      ? current.filter((item) => item !== slug)
      : [...current, slug]);
  };

  return (
    <dialog ref={dialog} className="sync-dialog panel" onCancel={(event) => {
      event.preventDefault();
      if (!importProblems.isPending) onClose();
    }}>
      <h2 className="section-title">Choose problems to import</h2>
      <p className="text-muted">Select the LeetCode solves you want to add to your revision queue.</p>
      {preview.isLoading && <p role="status">Fetching submissions…</p>}
      {preview.isError && <p role="alert">Couldn’t fetch submissions. <button onClick={() => preview.refetch()}>Try again</button></p>}
      {!preview.isLoading && !preview.isError && candidates.length === 0 && <p>No new problems to import.</p>}
      {candidates.length > 0 && (
        <>
          <button type="button" className="button" onClick={() => setSelected(
            selected.length === candidates.length ? [] : candidates.map((item) => item.titleSlug)
          )}>{selected.length === candidates.length ? 'Deselect all' : 'Select all'}</button>
          <div className="sync-dialog-list">
            {candidates.map((item) => (
              <label key={item.titleSlug}>
                <input type="checkbox" checked={selected.includes(item.titleSlug)} onChange={() => toggle(item.titleSlug)} />
                {item.title}
              </label>
            ))}
          </div>
        </>
      )}
      {importProblems.isError && <p role="alert">Import failed. Please try again.</p>}
      <div className="sync-dialog-actions">
        <button type="button" className="button" disabled={importProblems.isPending} onClick={onClose}>Cancel</button>
        <button type="button" className="button button-primary" disabled={!selected.length || importProblems.isPending}
          onClick={() => importProblems.mutate()}>
          {importProblems.isPending ? 'Importing…' : `Import selected (${selected.length})`}
        </button>
      </div>
    </dialog>
  );
}
