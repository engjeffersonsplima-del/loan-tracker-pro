import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { useAuth } from "@/hooks/useAuth";
import Index from "./pages/Index";
import Auth from "./pages/Auth";
import NotFound from "./pages/NotFound";
import { useEffect, useState } from 'react';
import { OfflineLoans } from '@/components/OfflineLoans';
import { readOfflineLoans } from '@/lib/offlineLoans';
import { Button } from '@/components/ui/button';

const queryClient = new QueryClient();

function AppRoutes() {
  const { user, loading } = useAuth();
  const [snapshot, setSnapshot] = useState(() => readOfflineLoans());
  const [offlineView, setOfflineView] = useState(!navigator.onLine);
  useEffect(() => {
    const update = () => setSnapshot(readOfflineLoans());
    window.addEventListener('offline-loans-changed', update);
    window.addEventListener('storage', update);
    return () => { window.removeEventListener('offline-loans-changed', update); window.removeEventListener('storage', update); };
  }, []);

  if (!user && snapshot && offlineView) return <OfflineLoans snapshot={snapshot} onRetry={() => { setOfflineView(false); window.location.reload(); }} onClear={() => setOfflineView(false)} />;

  if (loading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="text-center space-y-3">
          <div className="w-10 h-10 border-2 border-primary border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-sm text-muted-foreground">Carregando...</p>
          {snapshot && <Button variant="outline" onClick={() => setOfflineView(true)}>Consultar empréstimos salvos neste dispositivo</Button>}
        </div>
      </div>
    );
  }

  if (!user) {
    return <>{snapshot && <div className="p-4 text-center bg-muted"><p className="text-xs mb-2">Cópia local somente para consulta. Não é um login no Lovable Cloud.</p><Button variant="outline" onClick={() => setOfflineView(true)}>Consultar empréstimos salvos neste dispositivo</Button></div>}<Auth /></>;
  }

  return (
    <Routes>
      <Route path="/" element={<Index />} />
      <Route path="/index" element={<Index initialView="loans" />} />
      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <AppRoutes />
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
