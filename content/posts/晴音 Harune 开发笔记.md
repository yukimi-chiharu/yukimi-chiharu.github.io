---
title: "晴音 Harune 开发笔记"
date: 2026-11-29
tags: []
categories: []
description: ""
---

一些流水账。

GPT 告诉我学会 LSTM 之后就可以使用它来预测相对复杂的序列了。

midi 事件序列也是序列，所以可以用她来生成音乐 /jy/jy/jy

给这个生成音乐的项目起了一个名字，Harune，晴朗天空中传来的音乐。

## 2026.11.28

由于我希望这个项目伴随我学习，所以她应当是模块化而且渐进式的。

感觉涉及到 midi io 之类的东西应当放到后面进行，先把最简单的模型和训练流程跑通。

实现了一个能进行序列预测的 LSTM。支持输入若干序列然后使用这个 LSTM 预测输出序列。

### 一些 `pytorch` 细节

极大的高估了我的 `python` 水平。

因此记录一些使用 `pytorch` 的细节。

#### `nn.Module`

继承 `nn.Module` 可以使用 `pytorch` 的模型功能。可以对模型进行比较方便的管理。包括管理子模块和训练参数等。

```python
class LSTMModel(nn.Module):
    def __init__(self):
        super().__init__()

    def forward(self, x):
        ...
```

- 可使用 `nn.parameters()` 获得所有参数。

  ```python
  optimizer = torch.optim.Adam(
      model.parameters(),
      lr=0.001
  )
  ```

- 可使用 `nn.Parameter()` 注册参数。

  ```python
  self.W = nn.Parameter(
      data = torch.randn(
          input_dim + hidden_dim, 4 * hidden_dim
      ) * self.scale
  )
  ```

- 使用 `model(x)` 调用模型，而非 `model.forward(x)` ，因为 `pytorch` 会在调用 `forward` 前进行恰当的工作（包括定义的各种 `hook` 之类的东西）。

#### 张量操作

- 拼接

    `u = torch.cat([x, h], dim = -1)`
    
- 切割

    `f, i, g, o = torch.chunk(z, 4, dim = -1)`

- 获取大小

    `B, T, E = x.shape`
    
- 点乘

    ` c = f * c + i * g`

- 在原地（同一设备）上创建张量

     `h = x.new_zeros((B, self.hidden_dim))`

- 将若干张量堆叠在指定维度上

    `output = torch.stack(outputs, dim = 1) # (B, T, E)`

- 以某个序列作为下标取出某个张量的对应值

    `h, state = self.lstm(self.embedding[tokens], state)`

- 在指定的位置上加入一维

    `target.unsqueeze(-1) #-1表示最后一维`

- 


#### `python` 语法糖

- 数组取出第 $t$ 维

    `h, c = self.cell(x[:, t, :], h, c)`

### 模块化实现 LSTM

