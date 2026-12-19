import 'virtual:tokens.css';
import '../src/ui/fonts.ts';
import './preview.css';
import type { Preview } from '@storybook/preact-vite';

const preview: Preview = {
  parameters: {
    layout: 'padded',
    backgrounds: { disable: true },
    viewport: {
      options: {
        phone: { name: 'Phone', styles: { width: '390px', height: '844px' } },
        phoneLandscape: { name: 'Phone sideways', styles: { width: '844px', height: '390px' } },
        desktop: { name: 'Desktop', styles: { width: '1280px', height: '800px' } },
      },
    },
    a11y: { test: 'error' },
  },
  initialGlobals: { viewport: { value: 'phone', isRotated: false } },
};
export default preview;
