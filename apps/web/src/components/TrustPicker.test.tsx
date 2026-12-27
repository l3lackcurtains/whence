import { fireEvent, render } from '@solidjs/testing-library';
import { flush } from 'solid-js';
import { describe, expect, test, vi } from 'vitest';
import { TrustPicker } from './TrustPicker';

describe('<TrustPicker />', () => {
  test('starts with the official lists on', () => {
    const onChange = vi.fn();
    render(() => <TrustPicker onChange={onChange} />);
    flush();
    expect(JSON.parse(onChange.mock.calls.at(-1)![0])).toEqual({ official: true, signers: [] });
  });

  test('turning the official lists off leaves no policy', () => {
    const onChange = vi.fn();
    const { getByRole } = render(() => <TrustPicker onChange={onChange} />);
    flush();
    fireEvent.click(getByRole('checkbox'));
    flush();
    expect(onChange.mock.calls.at(-1)![0]).toBeNull();
  });

  test('a file without certificates is an error and adds nothing', async () => {
    const onChange = vi.fn();
    const { getByLabelText, findByRole } = render(() => <TrustPicker onChange={onChange} />);
    flush();
    const input = getByLabelText('Trust list PEM file') as HTMLInputElement;
    Object.defineProperty(input, 'files', { value: [new File(['hello'], 'x.pem')], configurable: true });
    fireEvent.change(input);
    expect((await findByRole('alert')).textContent).toMatch(/no PEM certificates/);
    flush();
    expect(JSON.parse(onChange.mock.calls.at(-1)![0]).signers).toEqual([]);
  });
});
