import { z } from 'zod';

// Mensagens do Zod que os schemas não customizam também saem em pt-BR. Aplicado uma única vez,
// pelo layout raiz; este módulo só tem esse efeito.
z.config(z.locales.pt());
