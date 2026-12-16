import { fireEvent, render } from '@solidjs/testing-library';
import { flush } from 'solid-js';
import { describe, expect, test, vi } from 'vitest';
import { DropZone } from './DropZone';

describe('<DropZone />', () => {
  test('passes a dropped file on', () => {
    const onFile = vi.fn();
    const { getByText } = render(() => <DropZone busy={false} onFile={onFile} />);
    const file = new File(['x'], 'a.jpg', { type: 'image/jpeg' });
    fireEvent.drop(getByText(/Drop an image/).parentElement!, { dataTransfer: { files: [file] } });
    expect(onFile).toHaveBeenCalledWith(file);
  });

  test('shows progress and disables the button while busy', () => {
    const { getByText, getByRole } = render(() => <DropZone busy={true} onFile={() => {}} />);
    flush();
    expect(getByText('Verifying…')).toBeInTheDocument();
    expect(getByRole('button')).toBeDisabled();
  });
});
