import type { ReactNode } from 'react';
import { useAppearance } from '../theme/Appearance';
import { PresentationExplore, PresentationHeader, PresentationProduct, PresentationSteps } from './presentation/Presentation';
import './workspace.css';

export function Workspace({ children }: { children: ReactNode }) {
  const { preferences, scheme, reducedMotion } = useAppearance();

  return <div className="workspace presentation-workspace">
    <PresentationHeader />
    <PresentationProduct />
    <div className="phone-chassis">
      <span className="presentation-phone-glass" aria-hidden="true" />
      <span className="presentation-phone-island" aria-hidden="true" />
      <span className="presentation-phone-home" aria-hidden="true" />
      <div className="phone" data-palette={`${preferences.brand}-${scheme}`} data-lite={reducedMotion}>
        <div className="phone-screen">{children}</div>
      </div>
    </div>
    <PresentationExplore />
    <PresentationSteps />
  </div>;
}
