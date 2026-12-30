import React from 'react';
import { render, screen } from '@testing-library/react';
import { BadgeType, CustomBadge, gradingBadge } from '../badges';

describe('CustomBadge', () => {
  it.each<[BadgeType, string]>([
    ['fully_automatic_grading', 'Fully automatic grading'],
    ['automatic_grading', 'Automatic grading'],
    ['manual_grading', 'Manual grading'],
    ['not_released', 'Not released'],
    ['released', 'Released'],
    ['completed', 'Completed'],
    ['pending', 'Pending'],
    ['grading_failed', 'Grading failed'],
    ['automatically_graded', 'Automatically graded'],
    ['not_graded', 'Not graded'],
    ['manually_graded', 'Manually graded'],
    ['edited', 'Edited']
  ])('renders the %s badge with the text "%s"', (type, label) => {
    render(<CustomBadge type={type} />);
    expect(screen.getByText(label)).toBeInTheDocument();
  });

  it('applies the badge style and a custom class name', () => {
    render(<CustomBadge type="released" className="custom-class" />);
    expect(screen.getByText('Released')).toHaveClass(
      ...gradingBadge.released.className.split(' '),
      'custom-class'
    );
  });
});
