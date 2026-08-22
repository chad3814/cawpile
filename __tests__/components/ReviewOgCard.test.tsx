/**
 * Tests for the ReviewOgCard share-preview component
 */
import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import ReviewOgCard from '@/components/share/ReviewOgCard';
import { ReviewOgCardProps } from '@/lib/og/cardData';

const baseProps: ReviewOgCardProps = {
  title: 'The Fifth Season',
  authors: 'N. K. Jemisin',
  coverDataUrl: 'data:image/jpeg;base64,AAAA',
  stars: 5,
  average: 7.4,
  facets: [
    { letter: 'C', score: 10 },
    { letter: 'A', score: 10 },
    { letter: 'W', score: 10 },
    { letter: 'P', score: 10 },
    { letter: 'I', score: 9 },
    { letter: 'L', score: null },
    { letter: 'E', score: 10 },
  ],
  footer: 'review by chad3814',
  hasRating: true,
};

describe('ReviewOgCard', () => {
  test('renders the title and authors', () => {
    render(<ReviewOgCard {...baseProps} />);
    expect(screen.getByText('The Fifth Season')).toBeInTheDocument();
    expect(screen.getByText('N. K. Jemisin')).toBeInTheDocument();
  });

  test('renders all seven CAWPILE letters', () => {
    render(<ReviewOgCard {...baseProps} />);
    for (const letter of ['C', 'A', 'W', 'P', 'I', 'L', 'E']) {
      expect(screen.getByText(letter)).toBeInTheDocument();
    }
  });

  test('renders a dash for a skipped facet', () => {
    render(<ReviewOgCard {...baseProps} />);
    expect(screen.getByText('—')).toBeInTheDocument();
  });

  test('renders the scores', () => {
    render(<ReviewOgCard {...baseProps} />);
    expect(screen.getAllByText('10')).toHaveLength(5);
    expect(screen.getByText('9')).toBeInTheDocument();
  });

  test('renders the attribution and brand mark', () => {
    render(<ReviewOgCard {...baseProps} />);
    expect(screen.getByText('review by chad3814 on')).toBeInTheDocument();
    expect(screen.getByText('cawpile.org')).toBeInTheDocument();
  });

  test('renders the brand mark alone when there is no attribution', () => {
    render(<ReviewOgCard {...baseProps} footer={null} />);
    expect(screen.queryByText(/review by/)).not.toBeInTheDocument();
    expect(screen.getByText('cawpile.org')).toBeInTheDocument();
  });

  test('renders a placeholder when there is no cover', () => {
    render(<ReviewOgCard {...baseProps} coverDataUrl={null} />);
    expect(screen.getByText('No cover')).toBeInTheDocument();
  });

  test('renders the cover image when present', () => {
    const { container } = render(<ReviewOgCard {...baseProps} />);
    expect(container.querySelector('img')).toHaveAttribute('src', 'data:image/jpeg;base64,AAAA');
  });

  test('replaces the score row with a notice when unrated', () => {
    render(<ReviewOgCard {...baseProps} hasRating={false} />);
    expect(screen.getByText('Not yet rated')).toBeInTheDocument();
    expect(screen.queryByText('C')).not.toBeInTheDocument();
  });

  test('renders the average out of ten', () => {
    render(<ReviewOgCard {...baseProps} />);
    expect(screen.getByText('7.4')).toBeInTheDocument();
    expect(screen.getByText('/10')).toBeInTheDocument();
  });

  test('omits the average when unrated', () => {
    render(<ReviewOgCard {...baseProps} hasRating={false} average={null} />);
    expect(screen.queryByText('/10')).not.toBeInTheDocument();
  });

  test('renders five star glyphs', () => {
    const { container } = render(<ReviewOgCard {...baseProps} />);
    expect(container.querySelectorAll('[data-testid="og-star"]')).toHaveLength(5);
  });
});
