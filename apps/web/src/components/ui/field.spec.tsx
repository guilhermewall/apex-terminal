import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Field } from './field';
import { Input } from './input';

describe('Field', () => {
  it('liga o rótulo ao controle', () => {
    render(
      <Field label="Nome completo">
        <Input name="name" />
      </Field>,
    );
    expect(screen.getByLabelText('Nome completo')).toHaveAttribute('name', 'name');
  });

  it('com erro: aria-invalid e aria-describedby apontando para a mensagem e a ajuda', () => {
    render(
      <Field
        label="Documento"
        hint="CPF ou passaporte."
        error="Informe o CPF completo (11 dígitos) ou o número do passaporte."
      >
        <Input name="document" />
      </Field>,
    );
    const input = screen.getByLabelText('Documento');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    const describedBy = input.getAttribute('aria-describedby')?.split(' ') ?? [];
    const error = screen.getByText(/Informe o CPF completo/);
    const hint = screen.getByText('CPF ou passaporte.');
    expect(describedBy).toContain(error.id);
    expect(describedBy).toContain(hint.id);
  });

  it('sem erro: sem aria-invalid', () => {
    render(
      <Field label="E-mail para confirmação">
        <Input name="email" />
      </Field>,
    );
    expect(screen.getByLabelText('E-mail para confirmação')).not.toHaveAttribute('aria-invalid');
  });

  it('opcional mostra "(opcional)" no rótulo', () => {
    render(
      <Field label="Observações" optional>
        <Input name="notes" />
      </Field>,
    );
    expect(screen.getByText('(opcional)')).toBeInTheDocument();
  });
});
