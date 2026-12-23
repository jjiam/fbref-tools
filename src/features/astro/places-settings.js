// ⚙️ settings — Places for the Astro tab: OpenStreetMap on/off, your fixed venues.
import { el } from '../../infrastructure/dom/dom.js';
import { geoSettings, saveGeoSettings, manualPlaces, setManualPlace } from '../../services/geo.js';

export function placesSection(rerender) {
    const g = geoSettings();
    const fixes = Object.keys(manualPlaces());
    return [
        el('h4', {}, 'Places (Astro tab)'),
        el(
            'label',
            {},
            el('input', {
                type: 'checkbox',
                checked: g.osm,
                on: {
                    change: e => {
                        saveGeoSettings({ osm: e.target.checked });
                        rerender();
                    },
                },
            }),
            "Use OpenStreetMap when Wikidata doesn't know a venue",
        ),
        el('p', { class: 'fd-hint' }, 'Venues are looked up once and remembered. OpenStreetMap data © OpenStreetMap contributors.'),
        el(
            'div',
            { class: 'fd-row' },
            el(
                'span',
                { class: 'fd-hint', style: 'margin:0' },
                fixes.length ? `Your fixed venues: ${fixes.length}` : 'No fixed venues (enter coordinates in the Astro tab to fix one).',
            ),
            fixes.length
                ? el(
                      'button',
                      {
                          class: 'fd-small-btn',
                          type: 'button',
                          title: fixes.join('\n'),
                          on: {
                              click: () => {
                                  if (confirm(`Remove your ${fixes.length} fixed venue(s)?`)) {
                                      fixes.forEach(v => setManualPlace(v, null));
                                      rerender();
                                  }
                              },
                          },
                      },
                      'Clear',
                  )
                : null,
        ),
    ];
}
