import { create } from 'zustand';
import type { Command } from '../plugins/types';

interface CommandStoreState {
  commands: Record<string, Command>;
  registerCommand: (cmd: Command) => void;
  unregisterCommand: (id: string) => void;
  executeCommand: (id: string) => Promise<void>;
}

export const useCommandStore = create<CommandStoreState>((set, get) => ({
  commands: {},

  registerCommand: (cmd) =>
    set((s) => ({ commands: { ...s.commands, [cmd.id]: cmd } })),

  unregisterCommand: (id) =>
    set((s) => {
      const next = { ...s.commands };
      delete next[id];
      return { commands: next };
    }),

  executeCommand: async (id) => {
    const cmd = get().commands[id];
    if (cmd) {
      await Promise.resolve(cmd.callback());
    } else {
      console.warn(`[commands] Unknown command: "${id}"`);
    }
  },
}));
