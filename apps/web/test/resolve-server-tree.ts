import { cloneElement, isValidElement, type ReactNode } from 'react';

/**
 * O jsdom não renderiza Server Components async: resolve na árvore os componentes `async` (as
 * composições das páginas) antes do render. Client Components ficam como estão.
 */
export async function resolveServerTree(node: ReactNode): Promise<ReactNode> {
  if (Array.isArray(node)) return Promise.all(node.map(resolveServerTree));
  if (!isValidElement<{ children?: ReactNode }>(node)) return node;
  const { type, props } = node;
  if (typeof type === 'function' && type.constructor.name === 'AsyncFunction') {
    return resolveServerTree(await (type as (p: unknown) => Promise<ReactNode>)(props));
  }
  if (props.children === undefined) return node;
  const children = await resolveServerTree(props.children);
  // Filhos como argumentos (não um array), como o JSX faria: sem aviso de key.
  return cloneElement(node, {}, ...(Array.isArray(children) ? children : [children]));
}
