import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export interface BookNote {
  id: string;
  ebookId: string;
  text: string;
  highlight?: string;
  createdAt: string;
}

export interface BookMark {
  ebookId: string;
  type: 'bookmark' | 'reading' | 'finished';
  updatedAt: string;
  progress?: number;
}

interface BookNotesState {
  notes: BookNote[];
  marks: BookMark[];

  // Notes actions
  addNote: (ebookId: string, text: string, highlight?: string) => void;
  updateNote: (noteId: string, text: string) => void;
  deleteNote: (noteId: string) => void;
  getNotesForBook: (ebookId: string) => BookNote[];

  // Marks actions
  setMark: (ebookId: string, type: BookMark['type'], progress?: number) => void;
  removeMark: (ebookId: string, type: BookMark['type']) => void;
  getMark: (ebookId: string) => BookMark | undefined;
  isBookmarked: (ebookId: string) => boolean;
  isFinished: (ebookId: string) => boolean;
}

function generateId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2);
}

export const useBookNotesStore = create<BookNotesState>()(
  persist(
    (set, get) => ({
      notes: [],
      marks: [],

      // Notes actions
      addNote: (ebookId, text, highlight) => {
        const note: BookNote = {
          id: generateId(),
          ebookId,
          text,
          highlight,
          createdAt: new Date().toISOString(),
        };
        set(state => ({ notes: [...state.notes, note] }));
      },

      updateNote: (noteId, text) => {
        set(state => ({
          notes: state.notes.map(n =>
            n.id === noteId ? { ...n, text } : n
          ),
        }));
      },

      deleteNote: (noteId) => {
        set(state => ({
          notes: state.notes.filter(n => n.id !== noteId),
        }));
      },

      getNotesForBook: (ebookId) => {
        return get().notes.filter(n => n.ebookId === ebookId);
      },

      // Marks actions
      setMark: (ebookId, type, progress) => {
        set(state => {
          const existing = state.marks.findIndex(
            m => m.ebookId === ebookId && m.type === type
          );
          if (existing >= 0) {
            const updated = [...state.marks];
            updated[existing] = {
              ...updated[existing],
              updatedAt: new Date().toISOString(),
              progress,
            };
            return { marks: updated };
          }
          return {
            marks: [
              ...state.marks,
              {
                ebookId,
                type,
                updatedAt: new Date().toISOString(),
                progress,
              },
            ],
          };
        });
      },

      removeMark: (ebookId, type) => {
        set(state => ({
          marks: state.marks.filter(
            m => !(m.ebookId === ebookId && m.type === type)
          ),
        }));
      },

      getMark: (ebookId) => {
        return get().marks.find(m => m.ebookId === ebookId);
      },

      isBookmarked: (ebookId) => {
        return get().marks.some(
          m => m.ebookId === ebookId && m.type === 'bookmark'
        );
      },

      isFinished: (ebookId) => {
        return get().marks.some(
          m => m.ebookId === ebookId && m.type === 'finished'
        );
      },
    }),
    {
      name: 'noor-book-notes',
      version: 1,
    }
  )
);