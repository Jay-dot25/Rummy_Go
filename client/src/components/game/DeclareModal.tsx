"use client";

import {
  AlertCircle,
  Award,
  CheckCircle2,
  X
} from "@/components/icons";
import React, { useEffect, useState } from "react";
import { Card } from "@/components/game/Card";
import { ClientEvaluator } from "@/lib/clientEvaluator";
import { useGameStore } from "@/store/useGameStore";
import { Card as CardType } from "@/types";

interface DeclareModalProps {
  onConfirmDeclare: (melds: CardType[][], declareCardId: string) => void;
  onClose: () => void;
}

export const DeclareModal: React.FC<DeclareModalProps> = ({
  onConfirmDeclare,
  onClose,
}) => {
  const { gameState, handGroups, privateHand, declareCardId } = useGameStore();
  const [selectedDeclareCardId, setSelectedDeclareCardId] = useState<string>(
    declareCardId || (privateHand.length === 14 ? privateHand[privateHand.length - 1].id : "")
  );

  useEffect(() => {
    if (declareCardId) {
      setSelectedDeclareCardId(declareCardId);
    }
  }, [declareCardId]);

  useEffect(() => {
    if (gameState && gameState.status !== "PLAYING") {
      onClose();
    }
  }, [gameState, onClose]);

  const declareCard = privateHand.find((c) => c.id === selectedDeclareCardId);

  // Clean melds excluding declare card
  const filteredMelds: CardType[][] = handGroups
    .map((group) => group.filter((c) => c.id !== selectedDeclareCardId))
    .filter((group) => group.length > 0);

  const totalCardsInMelds = filteredMelds.reduce((sum, g) => sum + g.length, 0);

  // Delegate validation to ClientEvaluator.validateDeclaration() for 100% server parity
  const declarationCheck = ClientEvaluator.validateDeclaration(filteredMelds);
  const evaluatedMelds = declarationCheck.evaluatedMelds;
  const pureCount = evaluatedMelds.filter((m) => m.type === "PURE_SEQUENCE").length;
  const impureCount = evaluatedMelds.filter((m) => m.type === "IMPURE_SEQUENCE").length;
  const totalSequences = pureCount + impureCount;
  const allGroupsValid = evaluatedMelds.every((m) => m.isValid);

  const hasPureSequence = pureCount >= 1;
  const hasTwoSequences = totalSequences >= 2;
  const hasExact13Cards = totalCardsInMelds === 13;
  const canDeclare = Boolean(declarationCheck.isValid && selectedDeclareCardId);

  const handleConfirm = () => {
    if (canDeclare && selectedDeclareCardId) {
      onConfirmDeclare(filteredMelds, selectedDeclareCardId);
      onClose();
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 overflow-y-auto">
      <div className="relative w-full max-w-2xl rounded-2xl bg-surface-2 border border-brass-deep/40 shadow-2xl p-6">
        {/* Close Button */}
        <button
          onClick={onClose}
          className="absolute top-4 right-4 p-1.5 rounded-full bg-surface-2 text-ink-muted hover:text-ink transition"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Modal Header */}
        <div className="flex items-center gap-3 mb-6">
          <div className="p-3 rounded-xl bg-brass/20 border border-brass-deep/40 text-brass-bright">
            <Award className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-xl font-black text-ink tracking-wide">Declare Rummy</h2>
            <p className="text-xs text-ink-muted">
              Verify your combinations and confirm your winning declaration.
            </p>
          </div>
        </div>

        {/* Declare Card Selection */}
        <div className="mb-6 p-4 rounded-xl bg-canvas/60 border border-line">
          <h3 className="text-xs font-bold text-brass-bright uppercase tracking-wider mb-2">
            1. Select Card to Discard into Declare Slot:
          </h3>
          <div className="flex items-center gap-2 overflow-x-auto py-2">
            {privateHand.map((card) => (
              <div
                key={card.id}
                onClick={() => setSelectedDeclareCardId(card.id)}
                className={`transition-all ${
                  selectedDeclareCardId === card.id
                    ? "ring-4 ring-brass -translate-y-2 rounded-lg"
                    : "opacity-75 hover:opacity-100"
                }`}
              >
                <Card card={card} size="sm" />
              </div>
            ))}
          </div>
          {declareCard && (
            <p className="text-[11px] text-ink-muted mt-2">
              Discarding: <strong className="text-brass-bright">{declareCard.rank} of {declareCard.suit}</strong> into declare slot
            </p>
          )}
        </div>

        {/* Verification Checkpoints */}
        <div className="mb-6 p-4 rounded-xl bg-canvas/60 border border-line space-y-2.5">
          <h3 className="text-xs font-bold text-brass-bright uppercase tracking-wider mb-2">
            2. Declaration Requirements:
          </h3>

          <div className="flex items-center justify-between text-xs">
            <span className="text-ink">Mandatory Pure Sequence (at least 1)</span>
            <div className="flex items-center gap-1.5 font-bold">
              {hasPureSequence ? (
                <span className="text-sage-bright flex items-center gap-1">
                  <CheckCircle2 className="w-4 h-4" /> {pureCount} found
                </span>
              ) : (
                <span className="text-clay-bright flex items-center gap-1">
                  <AlertCircle className="w-4 h-4" /> Missing
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center justify-between text-xs">
            <span className="text-ink">Total Sequences (at least 2)</span>
            <div className="flex items-center gap-1.5 font-bold">
              {hasTwoSequences ? (
                <span className="text-sage-bright flex items-center gap-1">
                  <CheckCircle2 className="w-4 h-4" /> {totalSequences} found
                </span>
              ) : (
                <span className="text-clay-bright flex items-center gap-1">
                  <AlertCircle className="w-4 h-4" /> Need at least 2
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center justify-between text-xs">
            <span className="text-ink">All Card Groups Valid (Sequences or Sets)</span>
            <div className="flex items-center gap-1.5 font-bold">
              {allGroupsValid ? (
                <span className="text-sage-bright flex items-center gap-1">
                  <CheckCircle2 className="w-4 h-4" /> Valid
                </span>
              ) : (
                <span className="text-clay-bright flex items-center gap-1">
                  <AlertCircle className="w-4 h-4" /> Invalid group found
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center justify-between text-xs">
            <span className="text-ink">Melds Card Count (Exactly 13 cards)</span>
            <div className="flex items-center gap-1.5 font-bold">
              {hasExact13Cards ? (
                <span className="text-sage-bright flex items-center gap-1">
                  <CheckCircle2 className="w-4 h-4" /> 13 / 13 cards
                </span>
              ) : (
                <span className="text-brass-bright flex items-center gap-1">
                  <AlertCircle className="w-4 h-4" /> {totalCardsInMelds} / 13 cards
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Modal Actions */}
        <div className="flex items-center justify-end gap-3">
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-surface-2 hover:bg-surface-3 text-ink text-sm font-semibold transition"
          >
            Cancel
          </button>
          <button
            onClick={handleConfirm}
            disabled={!canDeclare}
            className={`px-6 py-2 rounded-xl text-sm font-bold flex items-center gap-2 transition ${
              canDeclare
                ? "bg-brass hover:bg-brass-bright text-canvas shadow-lg shadow-black/45"
                : "bg-surface-2 text-ink-muted border border-line-strong cursor-not-allowed"
            }`}
          >
            <Award className="w-4 h-4" />
            <span>Confirm Win Declaration</span>
          </button>
        </div>
      </div>
    </div>
  );
};
