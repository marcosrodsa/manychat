import https from 'https';

const workflowUpdate = {
  name: 'ManyChat - Receptor de Comentários Instagram & Facebook',
  nodes: [
    {
      parameters: {
        httpMethod: 'POST',
        path: 'instagram-comments',
        responseMode: 'onReceived',
        responseData: 'allEntries',
        options: {}
      },
      name: 'Webhook ManyChat',
      type: 'n8n-nodes-base.webhook',
      typeVersion: 2,
      position: [180, 300],
      webhookId: 'b75f8fa2-68b3-4623-a178-5e48236d9341',
      id: 'webhook-node'
    },
    {
      parameters: {
        conditions: {
          boolean: [
            {
              value1: '={{ $json.body.automation.matched }}',
              value2: true
            }
          ]
        }
      },
      name: 'Regra Acionada?',
      type: 'n8n-nodes-base.if',
      typeVersion: 1,
      position: [420, 300],
      id: 'if-matched-node'
    },
    {
      parameters: {
        jsCode: `const body = $json.body || {};
return [{
  json: {
    tipo: 'LEAD_QUALIFICADO',
    username: body.user?.username || 'anonimo',
    user_id: body.user?.id,
    plataforma: body.platform || 'instagram',
    post_id: body.postId,
    comentario: body.comment?.text,
    regra_acionada: body.automation?.ruleName,
    status_envio: body.automation?.status,
    data_hora: body.timestamp || new Date().toISOString()
  }
}];`
      },
      name: 'Lead Qualificado (DM Enviada)',
      type: 'n8n-nodes-base.code',
      typeVersion: 2,
      position: [700, 200],
      id: 'lead-format-node'
    },
    {
      parameters: {
        jsCode: `const body = $json.body || {};
return [{
  json: {
    tipo: 'COMENTARIO_ORGANICO',
    username: body.user?.username || 'anonimo',
    comentario: body.comment?.text,
    plataforma: body.platform,
    post_id: body.postId,
    data_hora: body.timestamp || new Date().toISOString()
  }
}];`
      },
      name: 'Comentário Orgânico Geral',
      type: 'n8n-nodes-base.code',
      typeVersion: 2,
      position: [700, 420],
      id: 'organic-format-node'
    }
  ],
  connections: {
    'Webhook ManyChat': {
      main: [
        [
          {
            node: 'Regra Acionada?',
            type: 'main',
            index: 0
          }
        ]
      ]
    },
    'Regra Acionada?': {
      main: [
        [
          {
            node: 'Lead Qualificado (DM Enviada)',
            type: 'main',
            index: 0
          }
        ],
        [
          {
            node: 'Comentário Orgânico Geral',
            type: 'main',
            index: 0
          }
        ]
      ]
    }
  },
  settings: {
    executionOrder: 'v1'
  }
};

const payload = JSON.stringify(workflowUpdate);

const options = {
  hostname: 'n8n.ulbrads.site',
  port: 443,
  path: '/api/v1/workflows/WafgIZVVFqcp9PIh',
  method: 'PUT',
  headers: {
    'Content-Type': 'application/json',
    'Content-Length': Buffer.byteLength(payload),
    'X-N8N-API-KEY': 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiI3NzYxZDM2Yi1iMjg4LTRkOGItOTQ4OC0zYTRiYzVjNDY4NzAiLCJpc3MiOiJuOG4iLCJhdWQiOiJwdWJsaWMtYXBpIiwianRpIjoiN2UxODQ3NWEtZGJiNy00MTljLTliYzAtNTcxZTk1YmZhZTI3IiwiaWF0IjoxNzg5MzA5MTI2fQ.wnBF9mcBtpTubfrYSiQe-Sx8I0y5rjbHe-vuUf6YyVo'
  }
};

const req = https.request(options, (res) => {
  let data = '';
  res.on('data', c => data += c);
  res.on('end', () => {
    console.log('UPDATE N8N WORKFLOW STATUS:', res.statusCode);
    if (res.statusCode === 200) {
      console.log('Workflow atualizado com sucesso no n8n!');
    } else {
      console.error('Erro ao atualizar:', data);
    }
  });
});
req.write(payload);
req.end();
