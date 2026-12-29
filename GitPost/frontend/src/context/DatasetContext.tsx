import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { api, type DatasetStatusResponse, type DateRangeKey } from '../lib/api';
import { useAuth } from './AuthContext';

interface DatasetContextValue {
  datasetVersion: number;
  range: DateRangeKey;
  setRange: (r: DateRangeKey) => void;
  status: DatasetStatusResponse | null;
  refreshStatus: () => Promise<void>;
  notifyDatasetChanged: (nextStatus?: DatasetStatusResponse) => void;
  sidebarOpen: boolean;
  setSidebarOpen: (open: boolean) => void;
  alertCount: number;
  setAlertCount: (n: number) => void;
}

const DatasetContext = createContext<DatasetContextValue | null>(null);

export function DatasetProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [datasetVersion, setDatasetVersion] = useState(0);
  const [range, setRange] = useState<DateRangeKey>('6m');
  const [status, setStatus] = useState<DatasetStatusResponse | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [alertCount, setAlertCount] = useState(0);

  const refreshStatus = useCallback(async () => {
    if (!user) {
      setStatus(null);
      return;
    }
    try {
      const data = await api.getDatasetStatus();
      setStatus(data);
    } catch {
      // Non-fatal: individual pages show targeted errors
    }
  }, [user]);

  useEffect(() => {
    if (user) {
      void refreshStatus();
      setDatasetVersion((v) => v + 1);
    } else {
      setStatus(null);
    }
  }, [user, refreshStatus]);

  const notifyDatasetChanged = useCallback((nextStatus?: DatasetStatusResponse) => {
    if (nextStatus) {
      setStatus(nextStatus);
    } else {
      void refreshStatus();
    }
    setDatasetVersion((v) => v + 1);
  }, [refreshStatus]);

  return (
    <DatasetContext.Provider
      value={{
        datasetVersion,
        range,
        setRange,
        status,
        refreshStatus,
        notifyDatasetChanged,
        sidebarOpen,
        setSidebarOpen,
        alertCount,
        setAlertCount,
      }}
    >
      {children}
    </DatasetContext.Provider>
  );
}

export function useDataset(): DatasetContextValue {
  const ctx = useContext(DatasetContext);
  if (!ctx) {
    throw new Error('useDataset must be used inside DatasetProvider');
  }
  return ctx;
}
