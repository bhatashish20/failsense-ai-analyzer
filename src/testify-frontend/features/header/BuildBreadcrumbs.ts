import type { BreadcrumbItem } from './Types';

export function buildBreadcrumbs(
  pathname: string,
  search: string,
  searchParams: URLSearchParams,
): BreadcrumbItem[] {
  const batchTime = searchParams.get('batchTime');

  if (pathname.startsWith('/test-runs')) {
    return [{ label: 'Test Runs', path: '/test-runs' }];
  }

  if (pathname === '/scheduled-runs') {
    return [{ label: 'Scheduled Runs', path: '/scheduled-runs' }];
  }

  if (pathname === '/preferences') {
    return [{ label: 'Preferences', path: '/preferences' }];
  }

  if (pathname.startsWith('/settings')) {
    const crumbs: BreadcrumbItem[] = [
      { label: 'Settings', path: '/settings/users' },
    ];
    if (pathname.startsWith('/settings/manage-product-assignment')) {
      crumbs.push({
        label: 'Product Assignment',
        path: '/settings/manage-product-assignment',
      });
    } else if (pathname.startsWith('/settings/users')) {
      crumbs.push({ label: 'Users', path: '/settings/users' });
    }
    return crumbs;
  }

  if (pathname === '/ui/batch') {
    const isEliPlus = searchParams.get('type') === 'eli+';
    const batchLabel = isEliPlus ? 'ELI+ Test Batch' : 'UI [2.0] Test Batch';
    return [
      { label: 'Test Runs', path: '/test-runs' },
      {
        label: batchLabel,
        path: search ? `/ui/batch${search}` : '/ui/batch',
      },
    ];
  }

  if (
    pathname.startsWith('/ui-failing-tests') ||
    pathname.startsWith('/api-failing-tests')
  ) {
    const isApi = pathname.startsWith('/api-failing-tests');
    return [
      { label: 'Test Runs', path: '/test-runs' },
      {
        label: `${isApi ? 'API Failing Tests' : 'UI Failing Tests'}`,
        path: search
          ? `${isApi ? '/api-failing-tests' : '/ui-failing-tests'}${search}`
          : isApi
            ? '/api-failing-tests'
            : '/ui-failing-tests',
      },
    ];
  }

  if (pathname === '/ui/test') {
    const batchUidParam = searchParams.get('batch_uid');
    const typeParam = searchParams.get('type');
    const isEliPlus = typeParam === 'eli+';
    const batchLabel = isEliPlus ? 'ELI+ Test Batch' : 'UI [2.0] Test Batch';
    const detailsLabel = 'Test Details';
    const batchPath = batchUidParam
      ? `/ui/batch?batch_uid=${encodeURIComponent(batchUidParam)}${isEliPlus ? `&type=${encodeURIComponent('eli+')}` : ''}`
      : '/ui/batch';
    return [
      { label: 'Test Runs', path: '/test-runs' },
      { label: batchLabel, path: batchPath },
      { label: detailsLabel, path: `${pathname}${search}` },
    ];
  }

  if (
    pathname.startsWith('/ui-test-details') ||
    pathname.startsWith('/api-test-details')
  ) {
    const isApi = pathname.startsWith('/api-test-details');
    return [
      { label: 'Test Runs', path: '/test-runs' },
      {
        label: `${isApi ? 'API Failing Tests' : 'UI Failing Tests'}`,
        path: batchTime
          ? `${isApi ? '/api-failing-tests' : '/ui-failing-tests'}?batchTime=${encodeURIComponent(batchTime)}`
          : isApi
            ? '/api-failing-tests'
            : '/ui-failing-tests',
      },
      {
        label: `${isApi ? 'API Test Details' : 'UI Test Details'}`,
        path: pathname,
      },
    ];
  }

  return [];
}
