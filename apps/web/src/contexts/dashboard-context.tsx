"use client";

import {
  createContext,
  useCallback,
  useContext,
  useState,
  type ReactNode,
} from "react";
import { CreateUrlModal } from "@/components/urls/CreateUrlModal";

interface DashboardContextValue {
  mutationVersion: number;
  notifyUrlMutated: () => void;
  openCreateModal: () => void;
}

const DashboardContext = createContext<DashboardContextValue | undefined>(
  undefined,
);

export function DashboardProvider({ children }: { children: ReactNode }) {
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [mutationVersion, setMutationVersion] = useState(0);

  const notifyUrlMutated = useCallback(() => {
    setMutationVersion((version) => version + 1);
  }, []);

  const openCreateModal = useCallback(() => {
    setCreateModalOpen(true);
  }, []);

  return (
    <DashboardContext.Provider
      value={{
        mutationVersion,
        notifyUrlMutated,
        openCreateModal,
      }}
    >
      {children}
      <CreateUrlModal
        open={createModalOpen}
        onClose={() => setCreateModalOpen(false)}
        onCreated={() => notifyUrlMutated()}
      />
    </DashboardContext.Provider>
  );
}

export function useDashboard() {
  const context = useContext(DashboardContext);
  if (!context) {
    throw new Error("useDashboard must be used inside DashboardProvider");
  }
  return context;
}
