import { useStore } from '../state/store';
export const useToast = () => useStore((s) => s.toast);
