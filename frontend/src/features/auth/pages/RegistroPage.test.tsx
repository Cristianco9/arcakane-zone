import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { RegistroPage } from './RegistroPage';
import { ApiError } from '../api/registro';

const setSessionMock = vi.fn();
let authUser: unknown = null;

vi.mock('../AuthContext', () => ({
  useAuth: () => ({
    user: authUser,
    setSession: setSessionMock,
  }),
}));

const registrarMock = vi.fn();
vi.mock('../api/registro', async () => {
  const actual = await vi.importActual<typeof import('../api/registro')>(
    '../api/registro',
  );
  return {
    ...actual,
    registrarUsuario: (...args: unknown[]) => registrarMock(...args),
  };
});

function renderPagina() {
  return render(
    <MemoryRouter initialEntries={['/registro']}>
      <Routes>
        <Route path="/registro" element={<RegistroPage />} />
        <Route path="/catalogo" element={<div>Catalogo destino</div>} />
        <Route path="/perfil" element={<div>Perfil destino</div>} />
        <Route path="/iniciar-sesion" element={<div>Login destino</div>} />
      </Routes>
    </MemoryRouter>,
  );
}

async function completarFormulario() {
  const user = userEvent.setup();
  await user.type(screen.getByLabelText(/^Nombre/i), 'Ana');
  await user.type(screen.getByLabelText(/^Apellido/i), 'Gómez');
  await user.type(screen.getByLabelText(/^Usuario/i), 'anag');
  await user.type(screen.getByLabelText(/^Correo/i), 'ana@example.com');
  await user.type(screen.getByLabelText(/^Teléfono/i), '3001234567');
  await user.type(screen.getByLabelText(/^Contraseña$/i), 'secreto123');
  await user.type(screen.getByLabelText(/^Confirmar contraseña/i), 'secreto123');
}

beforeEach(() => {
  setSessionMock.mockReset();
  registrarMock.mockReset();
  authUser = null;
});

describe('RegistroPage (WF-04)', () => {
  it('renderiza todos los campos del wireframe', () => {
    renderPagina();
    expect(screen.getByLabelText(/^Nombre/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/^Apellido/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/^Usuario/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/^Correo/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/^Teléfono/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/^Contraseña$/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/^Confirmar contraseña/i)).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /Registrarme/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: /Inicia sesión/i }),
    ).toBeInTheDocument();
  });

  it('valida obligatorios y no llama a la API si hay errores de cliente', async () => {
    const user = userEvent.setup();
    renderPagina();
    await user.click(screen.getByRole('button', { name: /Registrarme/i }));

    expect(screen.getByText('El nombre es obligatorio.')).toBeInTheDocument();
    expect(screen.getByText('El correo es obligatorio.')).toBeInTheDocument();
    expect(screen.getByText('La contraseña es obligatoria.')).toBeInTheDocument();
    expect(registrarMock).not.toHaveBeenCalled();
  });

  it('valida formato de correo y coincidencia de contraseñas', async () => {
    const user = userEvent.setup();
    renderPagina();

    await user.type(screen.getByLabelText(/^Nombre/i), 'Ana');
    await user.type(screen.getByLabelText(/^Apellido/i), 'Gómez');
    await user.type(screen.getByLabelText(/^Usuario/i), 'anag');
    await user.type(screen.getByLabelText(/^Correo/i), 'no-es-email');
    await user.type(screen.getByLabelText(/^Contraseña$/i), 'secreto123');
    await user.type(screen.getByLabelText(/^Confirmar contraseña/i), 'otra12345');
    await user.click(screen.getByRole('button', { name: /Registrarme/i }));

    expect(screen.getByText('Ingresá un correo válido.')).toBeInTheDocument();
    expect(screen.getByText('Las contraseñas no coinciden.')).toBeInTheDocument();
    expect(registrarMock).not.toHaveBeenCalled();
  });

  it('al éxito guarda la sesión y redirige al catálogo', async () => {
    registrarMock.mockResolvedValue({
      token: 'jwt-abc',
      usuario: {
        id: 1,
        username: 'anag',
        email: 'ana@example.com',
        first_name: 'Ana',
        last_name: 'Gómez',
      },
    });
    renderPagina();
    await completarFormulario();
    await userEvent.click(screen.getByRole('button', { name: /Registrarme/i }));

    await waitFor(() =>
      expect(registrarMock).toHaveBeenCalledWith({
        first_name: 'Ana',
        last_name: 'Gómez',
        username: 'anag',
        email: 'ana@example.com',
        telefono: '3001234567',
        password: 'secreto123',
        password_confirm: 'secreto123',
      }),
    );
    await waitFor(() => expect(setSessionMock).toHaveBeenCalledTimes(1));
    expect(await screen.findByText('Catalogo destino')).toBeInTheDocument();
  });

  it('muestra mensajes del backend bajo el campo correspondiente (usuario/correo duplicado)', async () => {
    registrarMock.mockRejectedValue(
      new ApiError('Datos inválidos', 400, 'validation_error', {
        username: ['Ya existe un usuario con este nombre.'],
        email: ['Ya existe una cuenta con este correo.'],
      }),
    );
    renderPagina();
    await completarFormulario();
    await userEvent.click(screen.getByRole('button', { name: /Registrarme/i }));

    expect(
      await screen.findByText('Ya existe un usuario con este nombre.'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Ya existe una cuenta con este correo.'),
    ).toBeInTheDocument();
    expect(setSessionMock).not.toHaveBeenCalled();
  });

  it('muestra el mensaje del sobre como error general cuando no hay detalles por campo', async () => {
    registrarMock.mockRejectedValue(new ApiError('Servicio no disponible', 503));
    renderPagina();
    await completarFormulario();
    await userEvent.click(screen.getByRole('button', { name: /Registrarme/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Servicio no disponible',
    );
  });

  it('deshabilita el botón mientras la petición está en curso', async () => {
    let resolver!: (v: unknown) => void;
    registrarMock.mockReturnValue(
      new Promise((r) => {
        resolver = r;
      }),
    );
    renderPagina();
    await completarFormulario();
    await userEvent.click(screen.getByRole('button', { name: /Registrarme/i }));

    const boton = screen.getByRole('button', {
      name: /Creando cuenta|Registrarme/i,
    });
    expect(boton).toBeDisabled();

    resolver({
      token: 'jwt-abc',
      usuario: {
        id: 1,
        username: 'anag',
        email: 'ana@example.com',
        first_name: 'Ana',
        last_name: 'Gómez',
      },
    });
    await waitFor(() => expect(setSessionMock).toHaveBeenCalled());
  });

  it('si ya hay sesión redirige al perfil sin renderizar el formulario', () => {
    authUser = {
      id: 1,
      username: 'anag',
      email: 'a@b.c',
      first_name: 'A',
      last_name: 'G',
    };
    renderPagina();
    expect(screen.getByText('Perfil destino')).toBeInTheDocument();
    expect(screen.queryByLabelText(/^Usuario/i)).not.toBeInTheDocument();
  });
});