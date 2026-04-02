import type { NavigateFunction } from 'react-router-dom';
import type { BreadcrumbItem } from './Types';

export type HeaderBreadcrumbsProps = {
  items: BreadcrumbItem[];
  navigate: NavigateFunction;
};

const HeaderBreadcrumbs = ({ items, navigate }: HeaderBreadcrumbsProps) => {
  if (items.length === 0) {
    return null;
  }

  return (
    <nav className='breadcrumb-nav' aria-label='Breadcrumb'>
      <ol className='breadcrumb-list breadcrumb-list-flex'>
        {items.map((crumb, idx) => (
          <li
            key={crumb.label}
            className={`breadcrumb-item${idx === items.length - 1 ? ' breadcrumb-current' : ''}`}
          >
            {idx < items.length - 1 ? (
              <a
                href={crumb.path}
                onClick={(e) => {
                  if (e.metaKey || e.ctrlKey) return;
                  e.preventDefault();
                  navigate(crumb.path);
                }}
                className='breadcrumb-link'
              >
                {crumb.label}
              </a>
            ) : (
              <span className='breadcrumb-link breadcrumb-link-current'>
                {crumb.label}
              </span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
};

export default HeaderBreadcrumbs;
