import pypdfium2 as pdfium

pdf = pdfium.PdfDocument(r'docs/SCT_Пояснювальна_записка.pdf')
keys = [
    'ВСТУП',
    'РОЗДІЛ 1.',
    '1.1.',
    '1.2.',
    'РОЗДІЛ 2.',
    '2.1.',
    '2.2.',
    '2.3.',
    'РОЗДІЛ 3.',
    '3.1.',
    '3.2.',
    '3.3.',
    '3.4.',
    'ВИСНОВКИ',
    'СПИСОК ВИКОРИСТАНОЇ ЛІТЕРАТУРИ',
    'ДОДАТКИ',
    'Додаток А',
    'Додаток Б',
    'Додаток В',
]
pages = []
for i in range(len(pdf)):
    text = ' '.join(pdf[i].get_textpage().get_text_range().split())
    pages.append(text)

for key in keys:
    found = []
    for i, text in enumerate(pages):
        if i < 6:  # skip title/assignment/TOC
            continue
        if key in text:
            found.append(i + 1)
    print(f'{key}\t{found[:5]}')
print('pages', len(pdf))
