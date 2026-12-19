#!/usr/bin/env python3
"""Report import cycles among the TypeScript modules in src/.

Prints every strongly connected component of the import graph that has
more than one module, largest first, then the number of modules and the
number of import edges in the largest one. Only relative imports
(`from './x'`, `from '../x'`) are considered.

Run from the repository root: python3 scripts/cycles.py
"""
import os
import re
import sys

ROOT = 'src'
IMPORT_RE = re.compile(r"^import\s[^;]*?from\s+['\"](\.[^'\"]*)['\"]", re.M)


def import_graph(root):
    graph = {}
    for d, _, files in os.walk(root):
        for f in files:
            if not re.search(r'\.tsx?$', f):
                continue
            path = os.path.join(d, f)
            mod = os.path.splitext(path)[0]
            with open(path) as fh:
                text = fh.read()
            graph[mod] = {os.path.normpath(os.path.join(d, m.group(1)))
                          for m in IMPORT_RE.finditer(text)}
    # Drop imports that don't resolve to a module in the tree.
    return {m: deps & graph.keys() for m, deps in graph.items()}


def sccs(graph):
    """Tarjan's algorithm. Returns a list of components (lists of modules)."""
    index, low, stack, on_stack, out = {}, {}, [], set(), []
    counter = [0]

    def visit(v):
        index[v] = low[v] = counter[0]
        counter[0] += 1
        stack.append(v)
        on_stack.add(v)
        for w in graph[v]:
            if w not in index:
                visit(w)
                low[v] = min(low[v], low[w])
            elif w in on_stack:
                low[v] = min(low[v], index[w])
        if low[v] == index[v]:
            comp = []
            while True:
                w = stack.pop()
                on_stack.discard(w)
                comp.append(w)
                if w == v:
                    break
            out.append(sorted(comp))

    sys.setrecursionlimit(10000)
    for v in sorted(graph):
        if v not in index:
            visit(v)
    return out


def main():
    graph = import_graph(ROOT)
    cycles = sorted((c for c in sccs(graph) if len(c) > 1), key=len, reverse=True)
    if not cycles:
        print('no import cycles')
        return
    for comp in cycles:
        print(f'{len(comp)} modules:')
        for m in comp:
            print(f'  {m}')
    biggest = set(cycles[0])
    edges = sum(len(graph[m] & biggest) for m in biggest)
    print(f'largest cycle: {len(biggest)} modules, {edges} imports')


if __name__ == '__main__':
    main()
