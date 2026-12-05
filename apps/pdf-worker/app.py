import io
import re
import logging
from typing import Optional, List, Dict, Any
from decimal import Decimal, InvalidOperation
from fastapi import FastAPI, UploadFile, File, Form, HTTPException
from fastapi.responses import JSONResponse
import pdfplumber
from pdfminer.pdfdocument import PDFPasswordIncorrect

import utils.transport
import utils.session
logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(levelname)s - %(message)s')
logger = logging.getLogger(__name__)

app = FastAPI()

def parse_financial_amount(val: Any) -> Decimal:
    if val is None:
        return Decimal("0.0")
    s = str(val).strip()
    if not s or s in ('-', 'Nil', 'N/A', 'None', 'NULL'):
        return Decimal("0.0")
    is_neg = False
    if s.startswith('(') and s.endswith(')'):
        is_neg = True
    clean = re.sub(r'[^\d\.-]', '', s)
    if not clean or clean in ('.', '-'):
        return Decimal("0.0")
    try:
        d = Decimal(clean)
        return -abs(d) if is_neg else d
    except InvalidOperation:
        return Decimal("0.0")

def extract_via_tables(pdf: pdfplumber.PDF) -> List[Dict[str, Any]]:
    transactions = []
    date_regex = re.compile(r'\b\d{2,4}[-/][A-Za-z0-9]{2,4}[-/]\d{2,4}\b')

    for page_idx, page in enumerate(pdf.pages):
        tables = page.extract_tables()
        if not tables:
            continue

        for table in tables:
            if not table:
                continue

            header_idx = -1
            col_map = {}
            for r_idx, row in enumerate(table):
                row_str = [str(cell).strip().lower() for cell in row if cell]
                if any('trans' in c or 'date' in c for c in row_str) and any('balance' in c for c in row_str):
                    header_idx = r_idx
                    for c_idx, cell in enumerate(row):
                        if not cell:
                            continue
                        clow = str(cell).strip().lower()
                        if 'trans' in clow or 'date' in clow:
                            col_map['date'] = c_idx
                        elif 'debit' in clow or 'withdrawal' in clow:
                            col_map['debit'] = c_idx
                        elif 'credit' in clow or 'deposit' in clow:
                            col_map['credit'] = c_idx
                        elif 'balance' in clow:
                            col_map['balance'] = c_idx
                        elif any(k in clow for k in ('remark', 'narration', 'description', 'details')):
                            col_map['narration'] = c_idx
                    break

            start_r = header_idx + 1 if header_idx != -1 else 0
            for row in table[start_r:]:
                if not row or all(not cell for cell in row):
                    continue

                date_cell = str(row[col_map.get('date', 0)] or '').strip() if 'date' in col_map else ""
                date_match = date_regex.search(date_cell)

                debit_val = parse_financial_amount(row[col_map['debit']]) if 'debit' in col_map and col_map['debit'] < len(row) else Decimal("0.0")
                credit_val = parse_financial_amount(row[col_map['credit']]) if 'credit' in col_map and col_map['credit'] < len(row) else Decimal("0.0")
                balance_val = parse_financial_amount(row[col_map['balance']]) if 'balance' in col_map and col_map['balance'] < len(row) else Decimal("0.0")

                narration_parts = []
                for c_idx, cell in enumerate(row):
                    if c_idx not in (col_map.get('date'), col_map.get('debit'), col_map.get('credit'), col_map.get('balance')):
                        if cell:
                            clean_cell = str(cell).strip().replace('\n', ' ')
                            if clean_cell:
                                narration_parts.append(clean_cell)
                narration = " ".join(narration_parts)

                if date_match or debit_val > Decimal("0.0") or credit_val > Decimal("0.0") or balance_val > Decimal("0.0"):
                    tx_date = date_match.group(0) if date_match else (transactions[-1]['trans_date'] if transactions else "")
                    transactions.append({
                        "trans_date": tx_date,
                        "value_date": tx_date,
                        "narration": narration,
                        "debit": debit_val,
                        "credit": credit_val,
                        "balance": balance_val,
                        "reconciled": False
                    })
    return transactions

def extract_via_text(pdf: pdfplumber.PDF) -> List[Dict[str, Any]]:
    transactions = []
    date_pattern = re.compile(r"^\d{2,4}[-/][A-Za-z0-9]{2,4}[-/]\d{2,4}")
    current_tx = None

    for page in pdf.pages:
        text = page.extract_text(layout=True)
        if not text:
            continue
        for line in text.split("\n"):
            line_stripped = line.strip()
            if not line_stripped:
                continue

            match = date_pattern.search(line_stripped)
            if match:
                if current_tx:
                    transactions.append(current_tx)

                tokens = [t.strip() for t in re.split(r'\s{2,}', line_stripped) if t.strip()]
                if len(tokens) >= 3:
                    date_str = tokens[0]
                    num_candidates = []
                    original_num_tokens = []
                    for t in reversed(tokens[1:]):
                        parsed = parse_financial_amount(t)
                        if parsed > Decimal("0.0"):
                            num_candidates.append(parsed)
                            original_num_tokens.append(t)
                        else:
                            break

                    num_candidates.reverse()
                    original_num_tokens.reverse()

                    balance = Decimal("0.0")
                    credit = Decimal("0.0")
                    debit = Decimal("0.0")

                    if len(num_candidates) >= 2:
                        balance = num_candidates[-1]
                        credit = num_candidates[-2]
                    elif len(num_candidates) == 1:
                        credit = num_candidates[-1]

                    num_token_set = set(original_num_tokens)
                    narration_parts = [t for t in tokens[1:] if t not in num_token_set]
                    narration = " ".join(narration_parts)

                    current_tx = {
                        "trans_date": date_str,
                        "value_date": date_str,
                        "narration": narration,
                        "debit": debit,
                        "credit": credit,
                        "balance": balance,
                        "reconciled": False
                    }
                else:
                    current_tx = {
                        "trans_date": tokens[0] if tokens else "",
                        "value_date": tokens[0] if tokens else "",
                        "narration": " ".join(tokens[1:]),
                        "debit": Decimal("0.0"),
                        "credit": Decimal("0.0"),
                        "balance": Decimal("0.0"),
                        "reconciled": False
                    }
            elif current_tx:
                current_tx["narration"] += " " + line_stripped

    if current_tx:
        transactions.append(current_tx)
    return transactions

def reconcile_transactions(transactions: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    for i in range(len(transactions)):
        tx = transactions[i]
        deb = tx["debit"]
        cred = tx["credit"]
        bal = tx["balance"]

        if i > 0:
            prev_bal = transactions[i-1]["balance"]
            if prev_bal - deb + cred == bal and (deb > Decimal("0.0") or cred > Decimal("0.0")):
                tx["reconciled"] = True
            elif prev_bal - deb == bal and deb > Decimal("0.0"):
                tx["credit"] = Decimal("0.0")
                tx["reconciled"] = True
            elif prev_bal + cred == bal and cred > Decimal("0.0"):
                tx["debit"] = Decimal("0.0")
                tx["reconciled"] = True
            elif deb > Decimal("0.0") and cred == Decimal("0.0") and prev_bal + deb == bal:
                # Debit was actually credit
                tx["credit"] = deb
                tx["debit"] = Decimal("0.0")
                tx["reconciled"] = True
            elif cred > Decimal("0.0") and deb == Decimal("0.0") and prev_bal - cred == bal:
                # Credit was actually debit
                tx["debit"] = cred
                tx["credit"] = Decimal("0.0")
                tx["reconciled"] = True
            else:
                tx["reconciled"] = False
        else:
            tx["reconciled"] = True

    return transactions

@app.post("/parse")
async def parse_pdf(file: UploadFile = File(...), password: Optional[str] = Form(None)):
    logger.info(f"Received parse request for file: {file.filename}")
    contents = await file.read()
    buffer = io.BytesIO(contents)

    try:
        logger.info("Attempting to open PDF...")
        pdf = pdfplumber.open(buffer, password=password)
        logger.info(f"Successfully opened PDF with {len(pdf.pages)} pages.")
    except PDFPasswordIncorrect:
        logger.warning("PDF is encrypted and requires a password.")
        raise HTTPException(status_code=401, detail="ENCRYPTED_FILE_REQUIRES_PASSWORD")
    except Exception as e:
        logger.error(f"Failed to open PDF: {str(e)}")
        raise HTTPException(status_code=400, detail=f"Failed to open PDF: {str(e)}")

    try:
        logger.info("Extracting transactions using table layout parser...")
        transactions = extract_via_tables(pdf)

        if not transactions:
            logger.info("Table extraction returned 0 rows, falling back to text-line layout parser...")
            transactions = extract_via_text(pdf)

        logger.info(f"Extraction complete. Found {len(transactions)} transaction blocks. Reconciling math...")
        transactions = reconcile_transactions(transactions)
        reconciled_count = sum(1 for tx in transactions if tx.get("reconciled"))
        logger.info(f"Math reconciliation complete: {reconciled_count}/{len(transactions)} transactions reconciled.")

    finally:
        pdf.close()

    # Cast Decimal back to float for JSONResponse serialization
    for tx in transactions:
        tx["credit"] = float(tx["credit"])
        tx["debit"] = float(tx["debit"])
        tx["balance"] = float(tx["balance"])

    return JSONResponse(content={"transactions": transactions})
