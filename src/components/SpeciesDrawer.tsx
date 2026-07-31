import { AnimatePresence, motion } from 'motion/react';
import { ExternalLink, MapPin, X } from 'lucide-react';
import { statusStyle } from '../lib/conservation';
import type { Species } from '../types/species';

interface SpeciesDrawerProps {
  species: Species | null;
  isLoading: boolean;
  onClose: () => void;
}

const numberFormatter = new Intl.NumberFormat('pt-BR');

function TaxonomyRow({ label, value }: { label: string; value?: string }) {
  if (!value) {
    return null;
  }

  return (
    <div className="taxonomy__row">
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}

export function SpeciesDrawer({
  species,
  isLoading,
  onClose,
}: SpeciesDrawerProps) {
  return (
    <AnimatePresence>
      {(species || isLoading) && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="drawer__backdrop"
            onClick={onClose}
          />

          <motion.aside
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', stiffness: 300, damping: 32 }}
            className="drawer"
          >
            {isLoading || !species ? (
              <div className="drawer__loading">Carregando espécie...</div>
            ) : (
              <>
                <header className="drawer__header">
                  <div className="drawer__identity">
                    <div className="drawer__avatar">
                      {species.imageUrl ? (
                        <img
                          src={species.imageUrl}
                          alt={species.commonName}
                        />
                      ) : (
                        <span>🐾</span>
                      )}
                    </div>
                    <div>
                      <h2>{species.commonName}</h2>
                      <p className="drawer__scientific">
                        {species.scientificName}
                      </p>
                      <span
                        className="drawer__status"
                        style={{
                          backgroundColor: statusStyle(
                            species.conservationStatus,
                          ).color,
                          color: statusStyle(species.conservationStatus)
                            .textColor,
                        }}
                      >
                        {statusStyle(species.conservationStatus).label}
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={onClose}
                    className="drawer__close"
                    aria-label="Fechar"
                  >
                    <X size={20} />
                  </button>
                </header>

                <div className="drawer__body">
                  {species.imageUrl && (
                    <img
                      src={species.imageUrl}
                      alt={species.commonName}
                      className="drawer__hero"
                    />
                  )}

                  {species.summary && (
                    <section className="drawer__section">
                      <h3>Sobre</h3>
                      <p>{species.summary}</p>
                    </section>
                  )}

                  <section className="drawer__section">
                    <h3>
                      <MapPin size={16} /> Distribuição
                    </h3>
                    <p className="drawer__metric">
                      <strong>
                        {numberFormatter.format(
                          species.distribution.occurrenceCount,
                        )}
                      </strong>{' '}
                      ocorrências registradas no GBIF
                    </p>
                    <p className="drawer__hint">
                      Os pontos laranja no globo são{' '}
                      {species.distribution.points.length} amostras dessas
                      observações reais — não uma área estimada.
                    </p>
                  </section>

                  <section className="drawer__section">
                    <h3>Taxonomia</h3>
                    <dl className="taxonomy">
                      <TaxonomyRow
                        label="Reino"
                        value={species.taxonomy.kingdom}
                      />
                      <TaxonomyRow
                        label="Filo"
                        value={species.taxonomy.phylum}
                      />
                      <TaxonomyRow
                        label="Classe"
                        value={species.taxonomy.class}
                      />
                      <TaxonomyRow
                        label="Ordem"
                        value={species.taxonomy.order}
                      />
                      <TaxonomyRow
                        label="Família"
                        value={species.taxonomy.family}
                      />
                      <TaxonomyRow
                        label="Gênero"
                        value={species.taxonomy.genus}
                      />
                    </dl>
                  </section>

                  {species.sources.length > 0 && (
                    <section className="drawer__section">
                      <h3>Fontes</h3>
                      <ul className="sources">
                        {species.sources.map((source) => (
                          <li key={source.url}>
                            <a
                              href={source.url}
                              target="_blank"
                              rel="noreferrer noopener"
                            >
                              {source.name}
                              <ExternalLink size={13} />
                            </a>
                          </li>
                        ))}
                      </ul>
                    </section>
                  )}
                </div>
              </>
            )}
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}
