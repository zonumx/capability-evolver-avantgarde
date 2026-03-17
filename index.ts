import fs from 'fs/promises';
import path from 'path';
import { Skill, SkillContext, SkillResult } from '@openclaw/skill-sdk';
import { MemoryAnalyzer } from './lib/memoryAnalyzer';
import { StrategyOptimizer } from './lib/strategyOptimizer';
import { SelfUpdater } from './lib/selfUpdater';

interface EvolutionProposal {
  id: string;
  agentId: string;
  timestamp: string;
  area: string;
  description: string;
  suggestedChange: string;
  expectedImpact: number; // -1 a 1
  confidence: number; // 0-1
  status: 'pending' | 'applied' | 'rejected' | 'failed';
  appliedVersion?: string;
  result?: string;
}

interface EvolutionRecord {
  proposals: EvolutionProposal[];
  applied: Array<{
    proposalId: string;
    appliedAt: string;
    previousHash: string;
    newHash: string;
    result: string;
  }>;
  config: {
    autoApproveThreshold: number;
    maxEvolutionsPerDay: number;
    focusMetrics: string[];
  };
}

export default class CapabilityEvolverSkill implements Skill {
  name = 'capability-evolver-avantgarde';
  description = 'Evolucionador de capacidades para Avant Garde';
  private memoryPath: string;
  private memory: EvolutionRecord;
  private analyzer: MemoryAnalyzer;
  private optimizer: StrategyOptimizer;
  private updater: SelfUpdater;

  constructor() {
    this.memoryPath = path.join(process.env.HOME || '', '.openclaw', 'workspace', 'evolver_memory.json');
    this.memory = {
      proposals: [],
      applied: [],
      config: {
        autoApproveThreshold: 0.9,
        maxEvolutionsPerDay: 2,
        focusMetrics: ['win_rate', 'profit_factor', 'response_time']
      }
    };
    this.analyzer = new MemoryAnalyzer();
    this.optimizer = new StrategyOptimizer();
    this.updater = new SelfUpdater();
  }

  async onLoad(context: SkillContext): Promise<void> {
    console.log('🧠 Capability Evolver de Avant Garde cargado');
    await this.loadMemory();
    // Programar análisis periódico (opcional)
    this.schedulePeriodicAnalysis(context);
  }

  private async loadMemory(): Promise<void> {
    try {
      const data = await fs.readFile(this.memoryPath, 'utf-8');
      this.memory = JSON.parse(data);
    } catch (error) {
      await this.saveMemory();
    }
  }

  private async saveMemory(): Promise<void> {
    await fs.writeFile(this.memoryPath, JSON.stringify(this.memory, null, 2));
  }

  private schedulePeriodicAnalysis(context: SkillContext): void {
    // Cada 24h, analizar todos los agentes y proponer mejoras
    setInterval(async () => {
      // Obtener lista de agentes (simulado)
      const agentIds = ['director', 'athena', 'guardian', 'hermes', 'neptuno', 'cronos'];
      for (const agentId of agentIds) {
        try {
          const analysis = await this.analyzer.analyze(agentId);
          if (analysis.opportunities.length > 0) {
            const proposal = await this.optimizer.generateProposal(agentId, analysis);
            await this.addProposal(proposal);
            if (proposal.confidence >= this.memory.config.autoApproveThreshold) {
              await this.applyEvolution(proposal.id, true, context);
            } else {
              await this.notifyUser(context, `Nueva propuesta de evolución para ${agentId} (confianza ${proposal.confidence})`);
            }
          }
        } catch (e) {
          console.error(`Error analizando ${agentId}:`, e);
        }
      }
    }, 24 * 60 * 60 * 1000);
  }

  async execute(context: SkillContext): Promise<SkillResult> {
    const { userMessage, config, invokeSkill } = context;
    const content = userMessage.content;

    try {
      if (config) {
        if (config.autoApproveThreshold) this.memory.config.autoApproveThreshold = config.autoApproveThreshold;
        if (config.maxEvolutionsPerDay) this.memory.config.maxEvolutionsPerDay = config.maxEvolutionsPerDay;
        if (config.focusMetrics) this.memory.config.focusMetrics = config.focusMetrics;
        await this.saveMemory();
      }

      let result = '';

      if (content.includes('analiza mi rendimiento') || content.includes('analyze my performance')) {
        const agentMatch = content.match(/para (\w+)/i);
        const agentId = agentMatch ? agentMatch[1] : 'director';
        const periodMatch = content.match(/(day|week|month|all)/i);
        const period = periodMatch ? periodMatch[1].toLowerCase() as any : 'week';
        
        const analysis = await this.analyzer.analyze(agentId, period);
        result = this.formatAnalysis(analysis);
      }
      else if (content.includes('propón mejora') || content.includes('propose improvement')) {
        const agentMatch = content.match(/para (\w+)/i);
        const agentId = agentMatch ? agentMatch[1] : 'director';
        
        const analysis = await this.analyzer.analyze(agentId);
        const proposal = await this.optimizer.generateProposal(agentId, analysis);
        await this.addProposal(proposal);
        
        result = this.formatProposal(proposal);
        if (proposal.confidence >= this.memory.config.autoApproveThreshold) {
          await this.applyEvolution(proposal.id, true, context);
          result += '\n\n✅ Propuesta aprobada automáticamente y aplicada.';
        }
      }
      else if (content.includes('aplicar evolución') || content.includes('apply evolution')) {
        const idMatch = content.match(/id (\S+)/i);
        if (!idMatch) return { success: false, message: 'Especifica el ID de la propuesta' };
        const proposalId = idMatch[1];
        const approved = content.includes('aprobar') || content.includes('approve');
        
        const applyResult = await this.applyEvolution(proposalId, approved, context);
        result = applyResult;
      }
      else if (content.includes('listar evoluciones') || content.includes('list evolutions')) {
        const agentMatch = content.match(/para (\w+)/i);
        const agentId = agentMatch ? agentMatch[1] : undefined;
        result = this.listEvolutions(agentId);
      }
      else {
        result = `🧠 Soy el Evolucionador de Capacidades de Avant Garde. Puedo:
- Analizar rendimiento: "analiza mi rendimiento para [agente] [day/week/month/all]"
- Proponer mejoras: "propón mejora para [agente]"
- Aplicar evolución: "aplicar evolución id [id] aprobar/rechazar"
- Listar historial: "listar evoluciones para [agente]"

¿Qué necesitas?`;
      }

      return {
        success: true,
        message: result
      };

    } catch (error) {
      return {
        success: false,
        message: `Error en Capability Evolver: ${(error as Error).message}`
      };
    }
  }

  private async addProposal(proposal: EvolutionProposal): Promise<void> {
    this.memory.proposals.push(proposal);
    await this.saveMemory();
  }

  private async applyEvolution(proposalId: string, approved: boolean, context: SkillContext): Promise<string> {
    const proposal = this.memory.proposals.find(p => p.id === proposalId);
    if (!proposal) return `❌ Propuesta ${proposalId} no encontrada.`;

    if (!approved) {
      proposal.status = 'rejected';
      await this.saveMemory();
      return `❌ Propuesta ${proposalId} rechazada.`;
    }

    try {
      // Aplicar cambio (simulado - en realidad modificaría SKILL.md del agente)
      const previousHash = 'simulated_hash';
      const newHash = 'new_hash';
      
      // Aquí el updater modificaría el archivo del agente
      await this.updater.applyChange(proposal.agentId, proposal.suggestedChange);
      
      proposal.status = 'applied';
      proposal.appliedVersion = '1.0.' + (this.memory.applied.length + 1);
      
      this.memory.applied.push({
        proposalId,
        appliedAt: new Date().toISOString(),
        previousHash,
        newHash,
        result: 'pending'
      });
      
      await this.saveMemory();
      
      // Notificar al usuario
      await this.notifyUser(context, `✅ Evolución aplicada a ${proposal.agentId}: ${proposal.description}`);
      
      return `✅ Evolución aplicada correctamente. ID: ${proposal.id}`;
    } catch (error) {
      proposal.status = 'failed';
      await this.saveMemory();
      return `❌ Error al aplicar evolución: ${(error as Error).message}`;
    }
  }

  private formatAnalysis(analysis: any): string {
    let output = `📊 **Análisis de Rendimiento - ${analysis.agentId}**\n`;
    output += `Período: ${analysis.period}\n`;
    output += `Total interacciones: ${analysis.totalInteractions}\n`;
    output += `Tasa de éxito: ${(analysis.successRate * 100).toFixed(1)}%\n`;
    output += `Tareas más frecuentes: ${analysis.topTasks.join(', ')}\n`;
    output += `Herramientas más usadas: ${analysis.topTools.join(', ')}\n`;
    
    if (analysis.opportunities.length > 0) {
      output += '\n🔍 **Oportunidades detectadas:**\n';
      analysis.opportunities.forEach((opp: string, i: number) => {
        output += `${i+1}. ${opp}\n`;
      });
    }
    
    return output;
  }

  private formatProposal(proposal: EvolutionProposal): string {
    let output = `🔄 **Propuesta de Evolución ${proposal.id}**\n`;
    output += `Agente objetivo: ${proposal.agentId}\n`;
    output += `Área: ${proposal.area}\n`;
    output += `Descripción: ${proposal.description}\n`;
    output += `Cambio sugerido: ${proposal.suggestedChange}\n`;
    output += `Impacto esperado: ${proposal.expectedImpact > 0 ? '+' : ''}${(proposal.expectedImpact * 100).toFixed(0)}%\n`;
    output += `Confianza: ${(proposal.confidence * 100).toFixed(0)}%\n`;
    output += `Estado: ${proposal.status}\n`;
    return output;
  }

  private listEvolutions(agentId?: string): string {
    const filtered = agentId 
      ? this.memory.applied.filter(e => {
          const p = this.memory.proposals.find(p => p.id === e.proposalId);
          return p?.agentId === agentId;
        })
      : this.memory.applied;

    if (filtered.length === 0) return '📋 No hay evoluciones aplicadas aún.';

    let output = `📋 **Historial de Evoluciones**\n\n`;
    filtered.forEach((e, i) => {
      const p = this.memory.proposals.find(p => p.id === e.proposalId);
      output += `${i+1}. **${p?.agentId}** - ${p?.description} (${new Date(e.appliedAt).toLocaleDateString()})\n`;
    });
    return output;
  }

  private async notifyUser(context: SkillContext, message: string): Promise<void> {
    try {
      await context.invokeSkill('director-avantgarde', {
        action: 'receive_alert',
        alert: { type: 'evolution', message }
      });
    } catch (error) {
      console.error('Error notificando al Director:', error);
    }
  }
}