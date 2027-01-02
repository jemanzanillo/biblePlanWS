"""Convierte el PDF del plan anual (tabla de 3 meses por fila) en lecturas.json.

Uso:
    python -I scripts/plan_desde_pdf.py plan-de-lectura-de-la-biblia.pdf lecturas.json

Requiere pdfplumber. El 29 de febrero se agrega como día de repaso si el PDF
no lo trae. Al terminar imprime cuántos días leyó por mes: deben ser los del
calendario, o el script falla.
"""
import json
import re
import sys

import pdfplumber

sys.stdout.reconfigure(encoding='utf-8')

MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio',
         'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre']
DIAS_MES = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
REPASO = 'Día de repaso: ponte al día con las lecturas pendientes'

# Erratas y abreviaturas del PDF, a la forma que ya usa lecturas.json.
CORRECCIONES = [
    (r'\bExodo\b', 'Éxodo'),
    (r'\bZacacarías\b', 'Zacarías'),
    (r'\bHabacub\b', 'Habacuc'),
    (r'\bTimot\.', 'Timoteo'),
]


def normalizar(texto):
    texto = texto.replace('\u00ad', '-').replace('\u2013', '-')
    # El PDF separa con espacios el cruce de libros ("2 Reyes 25 - 1 Crónicas 1")
    # y sin espacios el rango de capítulos ("Génesis 1-3").
    texto = re.sub(r'\s+-\s+', ' - ', texto)
    for patron, reemplazo in CORRECCIONES:
        texto = re.sub(patron, reemplazo, texto)
    return re.sub(r'\s+', ' ', texto).strip()


def leer(ruta_pdf):
    plan = {}
    with pdfplumber.open(ruta_pdf) as pdf:
        for pagina in pdf.pages:
            ancho = pagina.width
            palabras = pagina.extract_words(x_tolerance=2.0, keep_blank_chars=False)
            # Agrupa por renglón (top) y por columna (tercio de la página).
            renglones = {}
            for p in palabras:
                clave = (round(p['top']), min(int(p['x0'] // (ancho / 3)), 2))
                renglones.setdefault(clave, []).append(p)
            meses_col = [None, None, None]
            for (top, col) in sorted(renglones):
                ps = sorted(renglones[(top, col)], key=lambda p: p['x0'])
                texto = ' '.join(p['text'] for p in ps)
                if texto in MESES:
                    meses_col[col] = MESES.index(texto) + 1
                    continue
                m = re.match(r'^(\d{2}) (.+)$', texto)
                if not m or meses_col[col] is None:
                    raise SystemExit(f'Renglón no reconocido: {texto!r}')
                clave_plan = f'{m.group(1)}-{meses_col[col]:02d}'
                if clave_plan in plan:
                    raise SystemExit(f'Día repetido: {clave_plan}')
                plan[clave_plan] = normalizar(m.group(2))
    plan.setdefault('29-02', REPASO)
    return plan


def main():
    ruta_pdf, ruta_json = sys.argv[1], sys.argv[2]
    plan = leer(ruta_pdf)
    ordenado = {}
    for mes, dias in enumerate(DIAS_MES, start=1):
        encontrados = [f'{d:02d}-{mes:02d}' for d in range(1, dias + 1) if f'{d:02d}-{mes:02d}' in plan]
        if len(encontrados) != dias:
            raise SystemExit(f'{MESES[mes - 1]}: {len(encontrados)} de {dias} días')
        for k in encontrados:
            ordenado[k] = plan[k]
    if len(ordenado) != len(plan):
        raise SystemExit('Hay claves fuera del calendario')
    # CRLF y sin salto final, como el lecturas.json original.
    with open(ruta_json, 'w', encoding='utf-8', newline='\r\n') as f:
        json.dump(ordenado, f, ensure_ascii=False, indent=2)
    print(f'{len(ordenado)} días escritos en {ruta_json}')


if __name__ == '__main__':
    main()
