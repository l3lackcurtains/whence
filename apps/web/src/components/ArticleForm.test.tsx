import { fireEvent, render } from '@solidjs/testing-library';
import { flush } from 'solid-js';
import { describe, expect, test, vi } from 'vitest';
import { ArticleForm } from './ArticleForm';

function choose(input: HTMLInputElement, file: File) {
  Object.defineProperty(input, 'files', { value: [file], configurable: true });
  fireEvent.change(input);
  flush();
}

describe('<ArticleForm />', () => {
  test('cannot be submitted until both files are chosen', () => {
    const { getByRole, getByLabelText } = render(() => (
      <ArticleForm busy={false} onSubmit={() => {}} />
    ));
    const submit = getByRole('button', { name: 'Verify article' });
    expect(submit).toBeDisabled();
    choose(getByLabelText(/Page HTML/) as HTMLInputElement, new File(['<p/>'], 'a.html'));
    expect(submit).toBeDisabled();
    choose(getByLabelText(/Manifest/) as HTMLInputElement, new File(['x'], 'a.c2pa'));
    expect(submit).toBeEnabled();
  });

  test('submits the html, the manifest bytes and a trimmed url', async () => {
    const onSubmit = vi.fn();
    const { getByRole, getByLabelText } = render(() => (
      <ArticleForm busy={false} onSubmit={onSubmit} />
    ));
    choose(getByLabelText(/Page HTML/) as HTMLInputElement, new File(['<p>hi</p>'], 'a.html'));
    choose(getByLabelText(/Manifest/) as HTMLInputElement, new File(['xyz'], 'a.c2pa'));
    fireEvent.input(getByLabelText(/Page URL/), { target: { value: ' https://example.org/a ' } });
    flush();
    fireEvent.click(getByRole('button', { name: 'Verify article' }));
    await vi.waitFor(() => expect(onSubmit).toHaveBeenCalled());
    const input = onSubmit.mock.calls[0][0];
    expect(input.html).toBe('<p>hi</p>');
    expect(input.htmlName).toBe('a.html');
    expect(input.url).toBe('https://example.org/a');
    expect(input.manifest.byteLength).toBe(3);
  });
});
