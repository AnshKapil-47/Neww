import { useCallback, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { ApiError } from './api';
import { useAuth } from './auth';
import { projectNameFromPrompt } from './parse';
import { savePendingPrompt } from './pending-prompt';
import { useProjects } from './projects';

/**
 * "Build" from anywhere: signed-in users get a new project that opens in the editor and sends the prompt;
 * visitors are sent to sign up and their prompt is kept for after that.
 */
export function useStartProject() {
  const { session } = useAuth();
  const { create } = useProjects();
  const nav = useNavigate();
  const [busy, setBusy] = useState(false);

  const start = useCallback(
    async (prompt: string): Promise<void> => {
      const text = prompt.trim();
      if (!text || busy) return;
      if (!session) {
        savePendingPrompt(text);
        nav('/signup', { state: { from: '/dashboard' } });
        return;
      }
      setBusy(true);
      try {
        const p = await create(projectNameFromPrompt(text));
        nav(`/projects/${p.id}`, { state: { prompt: text } });
      } catch (e) {
        toast.error(e instanceof ApiError ? e.message : 'Could not create the project');
        setBusy(false);
      }
    },
    [busy, session, create, nav],
  );
  return { start, busy };
}
