from main import clean_markdown

tests = [
    # Basic test cases - should preserve **bold** and *italic*
    'Hello **world** this is *test*',
    '**bold text** and *italic text*',
    'Mix **of both** *styles* here',
    # With headers and lists
    'Header # title with **bold** and *italic*',
    'Item A\n- bullet 1\n- bullet 2',
    '1. First\n2. Second\n3. Third',
    '# Header 1\n## Header 2\nSome text',
    # Plain text
    'Just plain text',
    # Code should be removed
    'Code: `print(1)` and block ```\nprint(2)\n```',
    # Realistic AI response about quantum computing
    'Quantum computing uses **qubits** that can be *both* 0 and 1 at the same time (superposition).\n\n### Key concepts\n\n* **Superposition**: Being in multiple states at once\n* **Entanglement**: Linked qubits that change instantly\n\n### Why it matters\n\n- Drug discovery (simulate molecules)\n- Cryptography (break encryption)\n- Optimization (shipping routes)',
]

for t in tests:
    result = clean_markdown(t)
    bold_markers = result.count('**')
    italic_stars = result.count('*')
    print('INPUT:  ', repr(t[:80]) + '...' if len(t) > 80 else repr(t))
    print('OUTPUT: ', repr(result))
    print('  Has **bold**:', bold_markers > 0, '| Has *italic* stars:', italic_stars)
    print()
