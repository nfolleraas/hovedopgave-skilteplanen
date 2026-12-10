import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import {
  createBrowserRouter,
  type LoaderFunctionArgs,
  RouterProvider,
} from 'react-router';
import App, { NotFoundPage, RouteErrorPage } from './app/App.js';
import { Providers } from './app/providers.js';
import { requireSession } from './app/require-session.js';
import { pageLoaders, pages, routes } from './app/router.js';
import { i18nReady } from './config/i18n.js';
import './index.css';

await i18nReady;

const root = document.getElementById('root');
if (!root) {
  throw new Error('Root element #root not found');
}

const router = createBrowserRouter([
  {
    Component: App,
    ErrorBoundary: RouteErrorPage,
    children: [
      ...Object.entries(pages).map(
        /**
         * Registers a page with session protection and its optional loader.
         * @param options - The route path and page component.
         * @returns The router configuration for the page.
         */
        ([path, Component]) => ({
          path,
          Component,
          loader:
            path === routes.login
              ? pageLoaders[path]
              : /**
                 * Verifies the session before running the page loader.
                 * @param options - The router loader arguments.
                 * @returns The page loader result or the verified session.
                 */
                async (options: LoaderFunctionArgs): Promise<unknown> => {
                  const session = await requireSession(options);
                  const pageLoader = pageLoaders[path];
                  return pageLoader ? pageLoader(options) : session;
                },
        }),
      ),
      { path: '*', Component: NotFoundPage, loader: requireSession },
    ],
  },
]);

createRoot(root).render(
  <StrictMode>
    <Providers>
      <RouterProvider router={router} />
    </Providers>
  </StrictMode>,
);
