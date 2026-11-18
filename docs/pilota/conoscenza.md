# Indice di conoscenza: stabilità e sensibilità (protocollo 1.0)

Come verificare che l’indice misuri qualcosa di stabile (stesse risposte se nulla cambia) e sensibile (cambia quando cambia ciò che la persona sa o l’ambiente). Metodo di calcolo: `spec/metodo.md` §5.

## Stabilità (test-retest)

1. **Sessione 1**: il partecipante compila il blocco di conoscenza prima di vedere il report e salva `answers.json`. Lancia la scansione (`--summary`).
2. **Sessione 2**, dopo 2-4 settimane, **senza aver riletto il report**: copia `answers.json` in una cartella nuova, cancella la sezione `calibration` e ricompila solo il blocco di conoscenza; nuova scansione.
3. Ambiente invariato: confronta l’inventario delle due sessioni (`prev.json` → `inventory`). Se è cambiato, la coppia va nell’analisi di sensibilità, non qui.

Misure, per partecipante:
- differenza assoluta dell’indice |I2 − I1|;
- accordo per voce: quota di voci con la stessa risposta (sì, no, non so) nelle due sessioni;
- voci «dimenticate» (stato `forgotten` nel report della sessione 2).

Criterio dichiarato in anticipo: l’indice è **stabile** se, sui partecipanti con ambiente invariato, la mediana di |I2 − I1| è ≤ 10 punti e la mediana dell’accordo per voce è ≥ 0,8. Con meno di 5 coppie si descrivono i casi senza concludere.

## Sensibilità

Tre situazioni, ciascuna con la direzione attesa:

| Situazione | Atteso |
|---|---|
| Dopo aver letto il report e corretto le convinzioni sbagliate (terza compilazione facoltativa) | l’indice sale; le «convinzioni da correggere» scendono |
| Un elemento nuovo nell’ambiente tra le sessioni (un server, un connettore) | il report lo segnala come novità; se non è conosciuto, «nuovo e non conosciuto» |
| Una voce che espone diventa sicura (rimedio applicato) | la voce esce dal denominatore se diventa neutra; l’indice non deve scendere per questo |

Si contano i casi in cui l’indice va nella direzione attesa, quelli in cui resta uguale e quelli in direzione opposta (da analizzare uno per uno).

## Cosa non si conclude

L’indice non misura la competenza della persona né la sicurezza dell’ambiente: misura l’accordo tra ciò che dice di sapere e ciò che la scansione vede, sulle voci che la scansione può verificare. Con un campione piccolo i criteri sopra sono indicazioni, non validazione.
