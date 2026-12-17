import { lazy } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MotionConfig } from 'framer-motion'
import { RequireAuth } from '@/app/auth'
import { DemoModeProvider } from '@/app/demo-mode'
import { PresentModeProvider } from '@/app/present-mode'
import { TooltipProvider } from '@/components/Overlay'
import { ToastProvider } from '@/components/Toast'
import { ApiError } from '@/services/api'
import { AppShell } from '@/layout/AppShell'
import { LatestRunRedirect } from '@/pages/LatestRunRedirect'

const ProjectsPage = lazy(() => import('@/pages/ProjectsPage'))
const ProjectOverviewPage = lazy(() => import('@/pages/ProjectOverviewPage'))
const NewProjectPage = lazy(() => import('@/pages/ProjectSetupPage').then((m) => ({ default: m.NewProjectPage })))
const ProjectSettingsPage = lazy(() => import('@/pages/ProjectSetupPage').then((m) => ({ default: m.ProjectSettingsPage })))
const MissionControlPage = lazy(() => import('@/pages/MissionControlPage'))
const AppMapPage = lazy(() => import('@/pages/AppMapPage'))
const ScenariosPage = lazy(() => import('@/pages/ScenariosPage'))
const TestCodePage = lazy(() => import('@/pages/TestCodePage'))
const ResultsPage = lazy(() => import('@/pages/ResultsPage'))
const CaseFilePage = lazy(() => import('@/pages/CaseFilePage'))
const RunsHistoryPage = lazy(() => import('@/pages/RunsHistoryPage'))
const NotFoundPage = lazy(() => import('@/pages/NotFoundPage'))

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 10_000,
      refetchOnWindowFocus: false,
      // Don't retry errors that won't fix themselves
      retry: (count, err) => !(err instanceof ApiError && ['not_configured', 'contract_pending', 'http'].includes(err.kind)) && count < 1,
    },
  },
})

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <DemoModeProvider>
          <PresentModeProvider>
            <MotionConfig reducedMotion="user">
              <TooltipProvider delayDuration={200}>
                <ToastProvider>
                  <Routes>
                    <Route
                      element={
                        <RequireAuth>
                          <AppShell />
                        </RequireAuth>
                      }
                    >
                      <Route index element={<Navigate replace to="/projects" />} />
                      <Route path="projects" element={<ProjectsPage />} />
                      <Route path="projects/new" element={<NewProjectPage />} />
                      <Route path="projects/:projectId" element={<ProjectOverviewPage />} />
                      <Route path="projects/:projectId/settings" element={<ProjectSettingsPage />} />
                      <Route path="projects/:projectId/runs" element={<RunsHistoryPage />} />
                      <Route path="runs" element={<RunsHistoryPage />} />
                      <Route path="runs/:runId" element={<MissionControlPage />} />
                      <Route path="runs/:runId/map" element={<AppMapPage />} />
                      <Route path="runs/:runId/scenarios" element={<ScenariosPage />} />
                      <Route path="runs/:runId/code" element={<TestCodePage />} />
                      <Route path="runs/:runId/results" element={<ResultsPage />} />
                      <Route path="runs/:runId/cases" element={<CaseFilePage />} />
                      <Route path="runs/:runId/cases/:scenarioId" element={<CaseFilePage />} />
                      {(['map', 'scenarios', 'code', 'results', 'cases'] as const).map((s) => (
                        <Route key={s} path={s} element={<LatestRunRedirect section={s} />} />
                      ))}
                      <Route path="*" element={<NotFoundPage />} />
                    </Route>
                  </Routes>
                </ToastProvider>
              </TooltipProvider>
            </MotionConfig>
          </PresentModeProvider>
        </DemoModeProvider>
      </BrowserRouter>
    </QueryClientProvider>
  )
}
