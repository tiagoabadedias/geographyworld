import { useEffect, useRef, useState } from 'react';
import { Search, X } from 'lucide-react';
import { searchSpecies } from '../lib/api';
import { statusStyle } from '../lib/conservation';
import type { Species } from '../types/species';

interface SearchBarProps {
  onSelect: (slug: string) => void;
}

export function SearchBar({ onSelect }: SearchBarProps) {
  const [term, setTerm] = useState('');
  const [results, setResults] = useState<Species[]>([]);
  const [isOpen, setIsOpen] = useState(false);
  const [isSearching, setIsSearching] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (term.trim().length < 2) {
      setResults([]);
      setIsOpen(false);
      return;
    }

    // Debounce: sem isso cada tecla vira uma requisição.
    const timer = setTimeout(() => {
      setIsSearching(true);
      searchSpecies(term.trim())
        .then((page) => {
          setResults(page.items);
          setIsOpen(true);
        })
        .catch(() => setResults([]))
        .finally(() => setIsSearching(false));
    }, 250);

    return () => clearTimeout(timer);
  }, [term]);

  useEffect(() => {
    const onClickOutside = (event: MouseEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };

    document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, []);

  const handleSelect = (slug: string) => {
    onSelect(slug);
    setIsOpen(false);
    setTerm('');
  };

  return (
    <div ref={containerRef} className="search">
      <div className="search__field">
        <Search size={18} className="search__icon" />
        <input
          type="search"
          value={term}
          onChange={(event) => setTerm(event.target.value)}
          onFocus={() => results.length > 0 && setIsOpen(true)}
          placeholder="Buscar um animal..."
          className="search__input"
          aria-label="Buscar animal"
        />
        {term && (
          <button
            type="button"
            onClick={() => setTerm('')}
            className="search__clear"
            aria-label="Limpar busca"
          >
            <X size={16} />
          </button>
        )}
      </div>

      {isOpen && (
        <div className="search__results">
          {results.length === 0 && !isSearching && (
            <p className="search__empty">
              Nenhum animal encontrado para “{term}”
            </p>
          )}

          {results.map((species) => {
            const style = statusStyle(species.conservationStatus);

            return (
              <button
                key={species.slug}
                type="button"
                onClick={() => handleSelect(species.slug)}
                className="search__result"
              >
                <span className="search__thumb">
                  {species.imageUrl ? (
                    <img src={species.imageUrl} alt={species.commonName} />
                  ) : (
                    '🐾'
                  )}
                </span>
                <span className="search__names">
                  <strong>{species.commonName}</strong>
                  <em>{species.scientificName}</em>
                </span>
                <span
                  className="search__status"
                  style={{
                    backgroundColor: style.color,
                    color: style.textColor,
                  }}
                  title={style.label}
                >
                  {style.code}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
