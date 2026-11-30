#ifndef RODA_H
#define RODA_H

#include "fila.h"
#include <string.h>

// a roda é a fila da mesa: quem está na frente joga agora
void passar_mao(tp_fila* f) {
    tp_jogador jogador;
    if (removeFila(f, &jogador)) {
        insereFila(f, jogador);
    }
}

void girar_roda(tp_fila* f, int n) {
    for (int i = 0; i < n; i++) {
        passar_mao(f);
    }
}

// primeiro jogador da dupla na ordem da roda, sem mexer na fila original
int jogador_da_dupla(tp_fila f, int dupla, tp_jogador* j_out) {
    tp_jogador j;
    while (removeFila(&f, &j)) {
        if (j.dupla == dupla) {
            *j_out = j;
            return 1;
        }
    }
    return 0;
}

// Quem está imediatamente depois do solicitante, inclusive na volta da mesa.
int proximo_ao_solicitante(tp_fila f, const char *nome, tp_jogador *saida) {
    tp_jogador j;
    for (int i = 0; i < 4 && removeFila(&f, &j); i++) {
        insereFila(&f, j);
        if (strcmp(j.nome, nome) == 0) return removeFila(&f, saida);
    }
    return 0;
}

#endif
