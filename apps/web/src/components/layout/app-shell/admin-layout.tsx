import type { ReactElement, ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import AdminSidebar from '../sidebar/sidebar.js';
import SidebarLayout from './sidebar-layout.js';

interface AdminLayoutProps {
  children: ReactNode;
}

/**
 * Renders the administration menu in the shared sidebar layout and places the
 * administrator page in the main content area.
 * @param props - The administrator page content
 * @returns The admin layout with its sidebar
 */
export default function AdminLayout({
  children,
}: AdminLayoutProps): ReactElement {
  const { t } = useTranslation();

  return (
    <SidebarLayout
      menuLabel={t('admin.openMenu')}
      renderSidebar={
        /**
         * Renders the sidebar and closes the mobile drawer on navigation.
         * @param onNavigate - Callback used after choosing a menu item
         * @returns The administration navigation menu
         */
        (onNavigate) => <AdminSidebar onNavigate={onNavigate} />
      }
    >
      {children}
    </SidebarLayout>
  );
}
